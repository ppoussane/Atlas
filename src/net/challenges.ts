// Challenges between players, as this device knows them (rules in challengeRules.ts): the signed-in player's list from
// the server, kept for the menus, how many of them want the player's attention (the badge on the title screen), and
// the player's count of wins, with the badge it last announced.

import { topBadge, type ChallengeBadge } from './challengeRules';
import { api } from './api';
import { currentAccount, onAccountChange } from './session';
import type { RaceChallenge } from './types';

let list: RaceChallenge[] | null = null;
/** The player's counted wins, from the same answer as the list. */
let wins = 0;
let listFor: number | null = null;
let loadedAt = 0;
let loading: { userId: number; done: Promise<void> } | null = null;
// Loads are numbered, so an answer that comes after a later one's is dropped.
let lastLoad = 0;
let shownLoad = 0;
const listeners = new Set<() => void>();
const SEEN_KEY = 'road-atlas.challenges-seen';
const BADGE_KEY = 'road-atlas.badge-seen';

const notify = () => {
  for (const fn of [...listeners]) fn();
};

/** Calls `fn` when the list changes (loaded, a challenge answered or sent, another player signed in). */
export function onChallenges(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The signed-in player's challenges, newest first (null: not loaded yet, or nobody is signed in). */
export function knownChallenges(): RaceChallenge[] | null {
  const id = currentAccount()?.user.id ?? null;
  return id !== null && listFor === id ? list : null;
}

/** The signed-in player's counted challenge wins (null: not loaded yet, or nobody is signed in). */
export function knownWins(): number | null {
  const id = currentAccount()?.user.id ?? null;
  return id !== null && listFor === id ? wins : null;
}

/**
 * Loads the list from the server, unless it was loaded in the last `maxAgeMs` (or is loading: with 0, it loads again
 * all the same, for something that just changed). Rejects when the server can't be reached.
 */
export function loadChallenges(maxAgeMs = 0): Promise<void> {
  const account = currentAccount();
  if (!account) return Promise.resolve();
  const userId = account.user.id;
  if (maxAgeMs > 0 && loading?.userId === userId) return loading.done;
  if (listFor === userId && Date.now() - loadedAt < maxAgeMs) return Promise.resolve();
  const n = ++lastLoad;
  const done = api
    .challenges()
    .then((res) => {
      if (currentAccount()?.user.id !== userId || n < shownLoad) return;
      shownLoad = n;
      list = res.challenges;
      wins = res.wins;
      listFor = userId;
      loadedAt = Date.now();
      notify();
    })
    .finally(() => {
      if (loading?.done === done) loading = null;
    });
  loading = { userId, done };
  return done;
}

/** Puts a challenge the server just sent back (sent, accepted, declined...) into the list. */
export function putChallenge(c: RaceChallenge): void {
  const id = currentAccount()?.user.id ?? null;
  if (id === null) return;
  // Lists still loading were read before this change.
  shownLoad = ++lastLoad;
  const rest = listFor === id && list ? list.filter((x) => x.id !== c.id) : [];
  list = [c, ...rest].sort((a, b) => b.id - a.id);
  listFor = id;
  notify();
}

/** The list is out of date (a run won a challenge): it loads again. */
export function forgetChallenges(): void {
  loadedAt = 0;
  loadChallenges().catch(() => undefined);
}

const time = (iso: string | null): number => (iso ? Date.parse(iso) : 0);

/** The latest thing that happened in a list: what "seen" means for it. */
const latest = (challenges: RaceChallenge[]): number => Math.max(0, ...challenges.map((c) => Math.max(time(c.createdAt), time(c.acceptedAt), time(c.finishedAt))));

/**
 * How many challenges want the player (`me`): requests waiting for their answer, and since they last looked
 * (`seenAt`), their challenges that were accepted, and those that ended in a way they didn't do themselves
 * (winning one with a run, they saw it happen).
 */
export function needsAttention(challenges: RaceChallenge[], me: number, seenAt: number): number {
  return challenges.filter((c) => {
    const sent = c.challenger.id === me;
    switch (c.status) {
      case 'pending':
        return !sent;
      case 'active':
        return sent && time(c.acceptedAt) > seenAt;
      case 'finished':
        return time(c.finishedAt) > seenAt && !(c.opponent.id === me && c.winnerId === me);
      case 'declined':
      case 'expired':
        return sent && time(c.finishedAt) > seenAt;
      case 'cancelled':
        return false;
    }
  }).length;
}

function seenAt(userId: number): number {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
    return Number(all[userId]) || 0;
  } catch {
    return 0;
  }
}

/** The badge's count for the signed-in player (0 until the list is loaded). */
export function attentionCount(): number {
  const account = currentAccount();
  const challenges = knownChallenges();
  return account && challenges ? needsAttention(challenges, account.user.id, seenAt(account.user.id)) : 0;
}

/** The player has looked at their challenges: what has happened so far no longer counts for the badge. */
export function markChallengesSeen(): void {
  const account = currentAccount();
  const challenges = knownChallenges();
  if (!account || !challenges) return;
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, number>;
    all[account.user.id] = Math.max(seenAt(account.user.id), latest(challenges));
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: the badge just stays.
  }
  notify();
}

/** Wins of the badge each player was last told about, by user id (localStorage), so each new badge is announced once. */
function badgesSeen(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(BADGE_KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}

/** The signed-in player's best badge, if they haven't been told about it yet (with `wins` counted wins). */
export function unseenBadge(wins: number): ChallengeBadge | null {
  const id = currentAccount()?.user.id;
  const badge = topBadge(wins);
  if (id === undefined || !badge) return null;
  return badge.wins > (Number(badgesSeen()[id]) || 0) ? badge : null;
}

/** The player has been told about the badge `wins` counted wins earn. */
export function markBadgeSeen(wins: number): void {
  const id = currentAccount()?.user.id;
  const badge = topBadge(wins);
  if (id === undefined || !badge) return;
  try {
    const all = badgesSeen();
    all[id] = Math.max(Number(all[id]) || 0, badge.wins);
    localStorage.setItem(BADGE_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: it's announced again next time.
  }
}

// Someone else signed in (or out): their list is another one.
onAccountChange(() => {
  list = null;
  wins = 0;
  listFor = null;
  loadedAt = 0;
  notify();
});
