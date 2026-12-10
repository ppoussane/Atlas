// Keeps a signed-in player's progress in step with the server (GET/PUT /api/race/save), and handles signing
// in and out. Every change is saved on the device first and reaches the server a moment later, or once the
// connection is back. When two devices both changed something, nothing bought or won is lost (see rebase()).

import { accountCopy, guestProgress, hasAccountCopy, onProgressChange, setAccountCopy, setGuestProgress, type AccountCopy } from '../storage';
import { api, ApiFailure, isOffline } from './api';
import { addGuest, cleanProgress, freshProgress, isFresh, rebase, sameProgress } from './progress';
import { currentAccount, onAccountChangeElsewhere, setAccount, type Account } from './session';
import type { GoogleSignIn, RaceProgress, RaceSaveResponse, RegisterRequest, VerifyRequest } from './types';

/** guest: not signed in. saved: the server has everything. syncing: sending. offline/error: will try again. */
export type SyncState = 'guest' | 'syncing' | 'saved' | 'offline' | 'error';

const SAVE_DELAY_MS = 1500;
const RETRY_MS = 20_000;
/** Look for changes from other devices at most this often when the game comes back to the front. */
const REFRESH_EVERY_MS = 30_000;

let state: SyncState = currentAccount() ? 'offline' : 'guest';
const stateListeners = new Set<(s: SyncState) => void>();
const reloadListeners = new Set<() => void>();
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let running: Promise<void> | null = null;
let again = false;
let lastRefresh = 0;

function setState(s: SyncState): void {
  if (s === state) return;
  state = s;
  for (const l of [...stateListeners]) l(s);
}

export const syncState = (): SyncState => state;

export function onSyncState(fn: (s: SyncState) => void): () => void {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

/** Calls `fn` when the progress on this device changed from outside the game (sign in or out, another device). */
export function onProgressReload(fn: () => void): () => void {
  reloadListeners.add(fn);
  return () => reloadListeners.delete(fn);
}

/** Tells the menus that the progress on this device changed from outside them. */
export function reloaded(): void {
  for (const l of [...reloadListeners]) l();
}

function schedule(ms: number): void {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void syncNow();
  }, ms);
}

/** The server's token is no longer good (expired, or signed out on another device): sign out here too. */
function lostSession(): void {
  setAccount(null);
  setState('guest');
  reloaded();
}

/** For a screen's own calls: an answer saying this device's sign-in is gone (401) signs out here too. True when it did. */
export function lostSignIn(e: unknown): boolean {
  if (!(e instanceof ApiFailure && e.status === 401)) return false;
  lostSession();
  return true;
}

/**
 * The server holds `theirs` at `revision`, which this device hasn't seen. Brings the copy up to date: our own
 * last save that got there (its answer lost), the server's copy when nothing changed here, or both merged.
 */
function reconcile(userId: number, theirs: RaceProgress | null, revision: number): AccountCopy {
  const copy = accountCopy(userId);
  const server = theirs ?? freshProgress();
  let next: AccountCopy;
  if (copy.pending && theirs && sameProgress(theirs, copy.pending)) {
    next = { progress: copy.progress, base: theirs, revision, dirty: !sameProgress(copy.progress, theirs), pending: null };
  } else if (copy.dirty) {
    const merged = rebase(server, copy.progress, copy.base ?? freshProgress());
    next = { progress: merged, base: theirs, revision, dirty: !sameProgress(merged, server), pending: null };
  } else {
    next = { progress: server, base: theirs, revision, dirty: false, pending: null };
  }
  setAccountCopy(userId, next);
  if (!sameProgress(next.progress, copy.progress)) reloaded();
  return next;
}

/** Sends this device's changes, merging first if another device saved in the meantime. */
async function push(keepalive: boolean): Promise<void> {
  const account = currentAccount();
  if (!account) return setState('guest');
  const id = account.user.id;
  for (let attempt = 0; attempt < 4; attempt++) {
    const copy = accountCopy(id);
    if (!copy.dirty) return setState('saved');
    setState('syncing');
    const sent = copy.progress;
    setAccountCopy(id, { ...copy, pending: sent });
    try {
      const res = await api.putSave(sent, copy.revision, keepalive);
      // Changes made while the request was out go with the next one.
      const now = accountCopy(id);
      const changed = !sameProgress(now.progress, sent);
      setAccountCopy(id, { progress: now.progress, base: res.progress ?? sent, revision: res.revision, dirty: changed, pending: null });
      if (!changed) return setState('saved');
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'save_conflict') {
        reconcile(id, e.body.progress ? cleanProgress(e.body.progress) : null, Number(e.body.revision) || 0);
        continue;
      }
      if (e instanceof ApiFailure && e.status === 401) return lostSession();
      setState(isOffline(e) ? 'offline' : 'error');
      schedule(RETRY_MS);
      return;
    }
  }
  setState('error');
  schedule(RETRY_MS);
}

/** Sends any changes now (one request at a time; changes made meanwhile follow right after). */
export function syncNow(keepalive = false): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await push(keepalive);
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

/**
 * Makes this device's copy of the account's progress: the server's, plus anything a guest earned on this
 * device (the guest save then starts again from zero, so nothing is counted twice).
 */
let joining: { userId: number; done: Promise<void> } | null = null;

function join(userId: number): Promise<void> {
  // One at a time: two at once would both add the guest's coins.
  if (joining?.userId === userId) return joining.done;
  const done = joinNow(userId).finally(() => {
    if (joining?.done === done) joining = null;
  });
  joining = { userId, done };
  return done;
}

async function joinNow(userId: number): Promise<void> {
  let reached = false;
  try {
    const server = await api.getSave();
    reached = true;
    if (server.revision !== accountCopy(userId).revision || !hasAccountCopy(userId)) reconcile(userId, server.progress, server.revision);
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) return lostSession();
    // Offline: carry on with this device's copy and send it later.
  }
  const guest = guestProgress();
  const copy = accountCopy(userId);
  if (!isFresh(guest)) {
    setAccountCopy(userId, { ...copy, progress: addGuest(copy.progress, guest), dirty: true });
    setGuestProgress(freshProgress());
  } else if (!hasAccountCopy(userId)) {
    setAccountCopy(userId, copy);
  }
  reloaded();
  if (accountCopy(userId).dirty) await syncNow();
  else setState(reached ? 'saved' : 'offline');
}

/** Picks up changes from other devices, then sends this device's own. */
export async function refresh(): Promise<void> {
  lastRefresh = Date.now();
  const account = currentAccount();
  if (!account) return setState('guest');
  const id = account.user.id;
  if (!hasAccountCopy(id)) return join(id); // signed in from another game on this site
  try {
    const server = await api.getSave();
    if (server.revision !== accountCopy(id).revision) reconcile(id, server.progress, server.revision);
    if (accountCopy(id).dirty) await syncNow();
    else setState('saved');
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) return lostSession();
    setState(isOffline(e) ? 'offline' : 'error');
    if (accountCopy(id).dirty) schedule(RETRY_MS);
  }
}

/**
 * Takes in a save the server changed itself (coins spent on a player's level, coins bought, a creator's share):
 * this device's own unsent changes are kept on top, as with a save from another device.
 */
export function takeServerSave(save: RaceSaveResponse): void {
  const account = currentAccount();
  if (!account) return;
  const id = account.user.id;
  if (save.revision === accountCopy(id).revision) return;
  const next = reconcile(id, save.progress, save.revision);
  if (next.dirty) schedule(SAVE_DELAY_MS);
  else setState('saved');
}

/**
 * Sends this device's changes and waits for the answer, before the server spends coins: it can only spend
 * coins it knows about. False when something is still unsent (offline, say).
 */
export async function flushSave(): Promise<boolean> {
  const account = currentAccount();
  if (!account) return false;
  await syncNow();
  return !accountCopy(account.user.id).dirty;
}

/** Signs in, or signs up with a username, with a texted code; then brings this device's progress into the account. */
export async function signInWithCode(req: VerifyRequest): Promise<Account> {
  const account = await api.verifyCode(req);
  setAccount(account);
  await join(account.user.id);
  return account;
}

/** Signs in with Google, or signs up with the server's ticket and a username; then brings this device's progress into the account. */
export async function signInWithGoogle(req: GoogleSignIn): Promise<Account> {
  const account = await api.googleSignIn(req);
  setAccount(account);
  await join(account.user.id);
  return account;
}

/**
 * Signs in with a username and password, then brings this device's progress into the account. `passwordReset`: an admin
 * set this password, so the account screen asks the player to pick their own.
 */
export async function signIn(login: string, password: string): Promise<{ account: Account; passwordReset: boolean }> {
  const { passwordReset, ...account } = await api.login(login, password);
  setAccount(account);
  await join(account.user.id);
  return { account, passwordReset: !!passwordReset };
}

/** Makes an account with a username and a password, then brings this device's progress into it. */
export async function signUp(req: RegisterRequest): Promise<Account> {
  const account = await api.register(req);
  setAccount(account);
  await join(account.user.id);
  return account;
}

/** Sends what's left, then signs out: the progress stays in the account, and this device starts a new guest game. */
export async function signOut(): Promise<void> {
  const account = currentAccount();
  if (!account) return;
  await Promise.race([syncNow(), new Promise((r) => setTimeout(r, 4000))]);
  void api.logout(account.token).catch(() => undefined);
  setAccount(null);
  setState('guest');
  reloaded();
}

let started = false;

/** Starts syncing: after changes, when the connection comes back, and when the game returns to the front. */
export function startSync(): void {
  if (started) return;
  started = true;
  onProgressChange(() => schedule(SAVE_DELAY_MS));
  // Signed in or out in another game or tab on this site.
  onAccountChangeElsewhere(() => {
    void refresh();
    reloaded();
  });
  window.addEventListener('online', () => void syncNow());
  document.addEventListener('visibilitychange', () => {
    if (!currentAccount()) return;
    if (document.hidden) {
      // The page may be closed next: send now, in a request that outlives the page.
      if (accountCopy(currentAccount()!.user.id).dirty) void syncNow(true);
    } else if (Date.now() - lastRefresh > REFRESH_EVERY_MS) {
      void refresh();
    }
  });
  void refresh();
}
