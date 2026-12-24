// Notifications from the server (server/src/notifications.ts): challenges sent to the signed-in player and news of
// theirs, players who went past their best on a level, answers to the bugs they reported, and whether a level they made
// was approved. The game asks for them once a minute while it's in view, and again when it comes back into view. The bell
// on the title screen counts the unread ones, and new ones pop up over the menus (ui/Notifications.tsx).

import { api } from './api';
import { forgetChallenges } from './challenges';
import { refreshMyLevels } from './levels';
import { currentAccount, onAccountChange } from './session';
import type { RaceNotification } from './types';

/** How often the game asks while it's in view. */
export const POLL_MS = 60_000;
/** Coming back into view, it asks again if the last answer is older than this. */
const STALE_MS = 20_000;
/** The newest notification each player had pop up on this device, by user id. */
const SHOWN_KEY = 'road-atlas.notes-shown';

let list: RaceNotification[] | null = null;
let unread = 0;
let listFor: number | null = null;
let loadedAt = 0;
let loading: { userId: number; done: Promise<void> } | null = null;
// Loads are numbered, so an answer that comes after a later one's is dropped.
let lastLoad = 0;
let shownLoad = 0;
let started = false;
const listeners = new Set<() => void>();

const notify = () => {
  for (const fn of [...listeners]) fn();
};

/** Calls `fn` when the list or the unread count changes. */
export function onNotifications(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

const mine = (): boolean => {
  const id = currentAccount()?.user.id ?? null;
  return id !== null && listFor === id;
};

/** The signed-in player's latest notifications, newest first (null: not loaded yet, or nobody is signed in). */
export const knownNotifications = (): RaceNotification[] | null => (mine() ? list : null);

/** How many notifications the signed-in player hasn't read (0 until loaded). */
export const unreadNotifications = (): number => (mine() ? unread : 0);

const newest = (notes: readonly RaceNotification[]): number => Math.max(0, ...notes.map((n) => n.id));

/**
 * Asks the server for the list, unless it answered in the last `maxAgeMs` (or is answering: with 0, it asks again
 * all the same). Rejects when the server can't be reached.
 */
export function loadNotifications(maxAgeMs = 0): Promise<void> {
  const account = currentAccount();
  if (!account) return Promise.resolve();
  const userId = account.user.id;
  if (maxAgeMs > 0 && loading?.userId === userId) return loading.done;
  if (listFor === userId && Date.now() - loadedAt < maxAgeMs) return Promise.resolve();
  const n = ++lastLoad;
  const done = api
    .notifications()
    .then((res) => {
      if (currentAccount()?.user.id !== userId || n < shownLoad) return;
      shownLoad = n;
      const before = listFor === userId && list ? newest(list) : null;
      list = res.notifications;
      unread = res.unread;
      listFor = userId;
      loadedAt = Date.now();
      const news = (kinds: string): boolean => before !== null && res.notifications.some((x) => x.id > before && x.kind.startsWith(kinds));
      // News of a challenge: the challenges' list (and the badge on its button) is out of date.
      if (news('challenge_')) forgetChallenges();
      // Of a level they made: so is this device's copy of it.
      if (news('level_')) void refreshMyLevels().catch(() => undefined);
      notify();
    })
    .finally(() => {
      if (loading?.done === done) loading = null;
    });
  loading = { userId, done };
  return done;
}

function readShown(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(SHOWN_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

function writeShown(userId: number, id: number): void {
  try {
    const all = readShown();
    all[userId] = Math.max(Number(all[userId]) || 0, id);
    localStorage.setItem(SHOWN_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: they may pop up again after a reload.
  }
}

/**
 * Which notifications to pop up: the unread ones newer than `shownUpTo` (the newest that popped up before), oldest
 * first. With null (none ever popped up on this device), none: the bell counts them.
 */
export function freshNotes(notes: readonly RaceNotification[], shownUpTo: number | null): RaceNotification[] {
  if (shownUpTo === null) return [];
  return notes.filter((n) => n.id > shownUpTo && !n.read).reverse();
}

/** The notifications to pop up now (freshNotes); from now on they count as popped up. */
export function takeFresh(): RaceNotification[] {
  const account = currentAccount();
  const notes = knownNotifications();
  if (!account || !notes) return [];
  const before = readShown()[account.user.id];
  writeShown(account.user.id, newest(notes));
  return freshNotes(notes, before === undefined ? null : Number(before) || 0);
}

/** The player has seen the list: everything in it is read (and won't pop up), here at once and on the server. */
export function markNotificationsRead(): void {
  const account = currentAccount();
  const notes = knownNotifications();
  if (!account || !notes || notes.length === 0) return;
  const top = newest(notes);
  writeShown(account.user.id, top);
  if (unread === 0 && notes.every((n) => n.read)) return;
  list = notes.map((n) => (n.read ? n : { ...n, read: true }));
  unread = 0;
  notify();
  const userId = account.user.id;
  api.readNotifications(top).then(
    (res) => {
      if (listFor !== userId || currentAccount()?.user.id !== userId) return;
      unread = res.unread;
      notify();
    },
    () => undefined, // marked read here; the server still counts them until the next time
  );
}

/** Starts asking the server now and then (once a page): every POLL_MS while the game is in view, and when it comes back. */
export function startNotifications(): void {
  if (started || typeof document === 'undefined') return;
  started = true;
  const ask = (maxAgeMs: number) => {
    if (document.visibilityState === 'visible' && currentAccount()) loadNotifications(maxAgeMs).catch(() => undefined);
  };
  window.setInterval(() => ask(POLL_MS / 2), POLL_MS);
  document.addEventListener('visibilitychange', () => ask(STALE_MS));
  ask(0);
}

// Someone else signed in (or out): their notifications are other ones.
onAccountChange(() => {
  list = null;
  unread = 0;
  listFor = null;
  loadedAt = 0;
  notify();
  if (started && currentAccount()) loadNotifications().catch(() => undefined);
});
