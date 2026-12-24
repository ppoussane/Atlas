// Keeps a signed-in player's progress in step with the server (GET/PUT /api/race/save), and handles signing
// in and out. Every change is saved on the device first and reaches the server a moment later, or once the
// connection is back. The coins are the server's: a save brings the runs it hasn't counted yet (claims) and
// what was bought, and the answer brings the server's balance and what it could pay for (net/wallet.ts).
// When two devices both changed something, nothing bought or won is lost (see mergeSave()).

import { bus } from '../bus';
import { accountCopy, hasAccountCopy, isOpen, onProgressChange, setAccountCopy, takeGuest, testCoins, type AccountCopy, type Claims } from '../storage';
import { api, ApiFailure, isOffline } from './api';
import { addGuest, afterSave, cleanProgress, freshProgress, isFresh, mergeSave, sameProgress } from './progress';
import { runReported } from './runs';
import { currentAccount, onAccountChangeElsewhere, setAccount, type Account } from './session';
import type { GoogleSignIn, RaceProgress, RaceSaveConflict, RaceSaveResponse, RaceWaiting, RegisterRequest, VerifyRequest } from './types';
import { MAX_CARRIED, MAX_CLAIMS } from './wallet';

/** guest: not signed in. saved: the server has everything. syncing: sending. offline/error: will try again. */
export type SyncState = 'guest' | 'syncing' | 'saved' | 'offline' | 'error';

const SAVE_DELAY_MS = 1500;
const RETRY_MS = 20_000;
/** Claims sent with a save made as the page closes: its request has to stay small (keepalive). */
const KEEPALIVE_CLAIMS = 20;
/** How long a claim that has to wait (RaceWaiting) isn't sent again, unless the game is started anew. */
const WAIT_MS = 30 * 60_000;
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
    // The run that just ended goes first: its own request (net/runs.ts) brings its place on the leaderboard.
    void runReported().then(() => syncNow());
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

/** Progress that differs from the server's copy in more than the coins (which are only a preview here). */
const changedFrom = (progress: RaceProgress, base: RaceProgress | null): boolean => !sameProgress({ ...progress, bank: 0 }, { ...(base ?? freshProgress()), bank: 0 });

/** Claims the server is holding back (its offline allowance is used up for now), and when to send them again. */
const held = new Map<string, number>();
const isDue = (claim: { key: string }): boolean => (held.get(claim.key) ?? 0) <= Date.now() && !isOpen(claim.key);

/** Something for the server: changes, or coins it hasn't counted yet. */
const hasNews = (copy: AccountCopy): boolean => copy.dirty || copy.claims.some(isDue) || copy.carried.some(isDue);

/** The claims left after an answer: those the server is done with go, and those that wait keep what is still to come. */
function claimsLeft(copy: Claims, settled: string[] = [], waiting: RaceWaiting[] = []): Claims {
  const done = new Set(settled);
  const left = new Map(waiting.map((w) => [w.key, w.left]));
  const keep = <T extends { key: string; left?: number }>(list: T[]): T[] =>
    list.filter((c) => !done.has(c.key)).map((c) => (left.has(c.key) ? { ...c, left: left.get(c.key) } : c));
  return { claims: keep(copy.claims), carried: keep(copy.carried) };
}

/**
 * The server holds `theirs` at `revision`, which this device hasn't seen (another device saved, the server changed the
 * coins itself, or the answer to a save of ours got lost). Takes it, with this device's unsent changes merged on top.
 */
function reconcile(userId: number, theirs: RaceProgress | null, revision: number, settled?: string[], waiting?: RaceWaiting[]): AccountCopy {
  const copy = accountCopy(userId);
  const server = theirs ?? freshProgress();
  const progress = copy.dirty ? mergeSave(server, copy.progress) : server;
  setAccountCopy(userId, { progress, base: theirs, revision, dirty: copy.dirty && changedFrom(progress, theirs), ...claimsLeft(copy, settled, waiting) });
  const next = accountCopy(userId);
  if (!sameProgress(next.progress, copy.progress)) reloaded();
  return next;
}

/** Sends this device's changes and uncounted runs, merging first if another device saved in the meantime. */
async function push(keepalive: boolean): Promise<void> {
  const account = currentAccount();
  if (!account) return setState('guest');
  const id = account.user.id;
  let conflicts = 0;
  for (let round = 0; round < 50 && conflicts < 4; round++) {
    const copy = accountCopy(id);
    if (!hasNews(copy)) return setState('saved');
    const runs = copy.claims.filter(isDue).slice(0, keepalive ? KEEPALIVE_CLAIMS : MAX_CLAIMS);
    const carried = copy.carried.filter(isDue).slice(0, MAX_CARRIED);
    setState('syncing');
    const sent = copy.progress;
    try {
      const res = await api.putSave({ progress: sent, revision: copy.revision, runs, carried }, keepalive);
      const keys = [...runs, ...carried].map((c) => c.key);
      // (A server from before it kept the coins takes them as the save has them, and says nothing about the claims.)
      const settled = res.settled ?? keys;
      for (const key of keys) if (!settled.includes(key)) held.set(key, Date.now() + WAIT_MS);
      // The server's answer, with the changes made while the request was out on top (they go with the next one).
      const now = accountCopy(id);
      const saved = res.progress ?? freshProgress();
      const progress = afterSave(saved, sent, now.progress);
      setAccountCopy(id, { progress, base: saved, revision: res.revision, dirty: changedFrom(progress, saved), ...claimsLeft(now, settled, res.waiting) });
      if (!sameProgress(accountCopy(id).progress, now.progress)) reloaded();
      if (res.refused?.length) bus.emit('net:refused', res.refused);
    } catch (e) {
      if (e instanceof ApiFailure && e.code === 'save_conflict') {
        conflicts++;
        const { progress, revision, settled, waiting } = e.body as unknown as RaceSaveConflict;
        reconcile(id, progress ? cleanProgress(progress) : null, Number(revision) || 0, settled, waiting);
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
 * Makes this device's copy of the account's progress: the server's, plus what a guest played and bought on this
 * device. The guest's runs go to the server as claims, and what the guest bought is charged then; the guest save
 * starts again from zero, so nothing is counted twice.
 */
let joining: { userId: number; done: Promise<void> } | null = null;

function join(userId: number): Promise<void> {
  // One at a time: two at once would both take the guest's runs.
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
    // (An admin's test coins aren't a guest's to bring along: the server gives the account its own.)
    const server = (testCoins() > 0 && (await api.perks()).save) || (await api.getSave());
    reached = true;
    if (server.revision !== accountCopy(userId).revision || !hasAccountCopy(userId)) reconcile(userId, server.progress, server.revision);
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) return lostSession();
    // Offline: carry on with this device's copy and send it later.
  }
  const guest = takeGuest();
  const copy = accountCopy(userId);
  if (!isFresh(guest.progress) || guest.claims.length > 0 || guest.carried.length > 0) {
    setAccountCopy(userId, {
      ...copy,
      progress: addGuest(copy.progress, guest.progress),
      dirty: true,
      claims: [...copy.claims, ...guest.claims],
      carried: [...copy.carried, ...guest.carried],
    });
  } else if (!hasAccountCopy(userId)) {
    setAccountCopy(userId, copy);
  }
  reloaded();
  if (hasNews(accountCopy(userId))) await syncNow();
  else setState(reached ? 'saved' : 'offline');
}

/** Sends this device's changes, picking up the ones from other devices on the way; without any, looks for theirs. */
export async function refresh(): Promise<void> {
  lastRefresh = Date.now();
  const account = currentAccount();
  if (!account) return setState('guest');
  const id = account.user.id;
  if (!hasAccountCopy(id)) return join(id); // signed in from another game on this site
  // (Sent first: if another device saved, the answer says so, and which of our claims an earlier save brought already.)
  if (hasNews(accountCopy(id))) return syncNow();
  try {
    const server = await api.getSave();
    if (server.revision !== accountCopy(id).revision) reconcile(id, server.progress, server.revision);
    setState('saved');
  } catch (e) {
    if (e instanceof ApiFailure && e.status === 401) return lostSession();
    setState(isOffline(e) ? 'offline' : 'error');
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
  if (hasNews(next)) schedule(SAVE_DELAY_MS);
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
  return !hasNews(accountCopy(account.user.id));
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
      if (hasNews(accountCopy(currentAccount()!.user.id))) void syncNow(true);
    } else if (Date.now() - lastRefresh > REFRESH_EVERY_MS) {
      void refresh();
    }
  });
  void refresh();
}
