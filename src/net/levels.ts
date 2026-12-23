// Players' levels on this device. The ones the signed-in player may drive (their own, and the ones they bought)
// are kept in the device's storage, so they can be played offline and after a restart, and the game is told about
// them (game/levels.ts). Lists of everyone's levels come from the server each time (see ui/Levels.tsx).

import { setPlayerLevels, type LevelDef } from '../game/levels';
import { userLevelDef } from '../game/userLevels';
import { t } from '../i18n';
import { api } from './api';
import { currentAccount, onAccountChange } from './session';
import { flushSave, takeServerSave } from './sync';
import type { RaceLevelInfo } from './types';

const key = (userId: number) => `road-atlas.levels.${userId}`;
/** The most levels kept on the device (made and bought). */
const KEEP = 500;

function read(userId: number): RaceLevelInfo[] {
  try {
    const raw = localStorage.getItem(key(userId));
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list.filter((l) => l && typeof l === 'object' && typeof l.id === 'string' && l.settings) as RaceLevelInfo[]) : [];
  } catch {
    return [];
  }
}

function write(userId: number, list: RaceLevelInfo[]): void {
  try {
    localStorage.setItem(key(userId), JSON.stringify(list.slice(0, KEEP)));
  } catch {
    // Storage blocked or full: the levels still work until the page closes.
  }
}

/** How the game sees a player's level. */
export const levelDef = (l: RaceLevelInfo): LevelDef =>
  userLevelDef({ id: l.id, name: l.name, creator: l.creator.username, price: l.price, settings: l.settings });

/** Whether the signed-in player may drive it: theirs or bought, and not removed by an admin. */
export const drivable = (l: RaceLevelInfo): boolean => l.unlocked && l.status !== 'removed';

/** The signed-in player's own and bought levels on this device, newest first. */
export function myLevels(): RaceLevelInfo[] {
  const account = currentAccount();
  return account ? read(account.user.id) : [];
}

let stopped = false;

/** Whether an admin has stopped the signed-in player from making levels, as the server last said. */
export const levelsStopped = (): boolean => stopped;

const listeners = new Set<() => void>();

/** Calls `fn` when the player's own or bought levels change. */
export function onMyLevels(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function apply(list: RaceLevelInfo[]): void {
  setPlayerLevels(list.filter(drivable).map(levelDef));
  for (const l of [...listeners]) l();
}

/** Keeps a level's latest details: kept while the player may drive it (made or bought), dropped otherwise. */
export function rememberLevel(info: RaceLevelInfo): void {
  const account = currentAccount();
  if (!account) return;
  const list = read(account.user.id).filter((l) => l.id !== info.id);
  if (drivable(info)) list.unshift(info);
  write(account.user.id, list);
  apply(list);
}

/**
 * Buys a player's level for the signed-in player, at the price they were shown (the server takes the coins from
 * the saved progress, and answers 409 price_changed if the maker changed it). Afterwards it's theirs to drive.
 */
export async function buyLevel(info: RaceLevelInfo): Promise<RaceLevelInfo> {
  // The server can only spend coins it knows about: send this device's first.
  if (!(await flushSave())) throw new Error(t("You're offline. Connect to the internet to open levels."));
  const res = await api.unlockLevel(info.id, info.price);
  takeServerSave(res.save);
  rememberLevel(res.level);
  return res.level;
}

/** Fetches the player's own and bought levels from the server (the device's copy is used until it answers). */
export async function refreshMyLevels(): Promise<void> {
  const account = currentAccount();
  if (!account) return apply([]);
  const all: RaceLevelInfo[] = [];
  let mayNotMake = false;
  for (const sort of ['mine', 'bought'] as const) {
    for (let offset = 0; all.length < KEEP; offset += 50) {
      const page = await api.levels(sort, offset, 50);
      all.push(...page.levels);
      if (sort === 'mine') mayNotMake = !!page.stopped;
      if (page.levels.length < 50) break;
    }
  }
  if (currentAccount()?.user.id !== account.user.id) return; // signed out or in as someone else meanwhile
  stopped = mayNotMake;
  write(account.user.id, all);
  apply(all);
}

let started = false;

/** Tells the game about the player's levels now, and again whenever someone signs in or out. */
export function startLevels(): void {
  if (started) return;
  started = true;
  apply(myLevels());
  onAccountChange(() => {
    stopped = false;
    apply(myLevels());
    void refreshMyLevels().catch(() => undefined);
  });
  if (currentAccount()) void refreshMyLevels().catch(() => undefined);
}
