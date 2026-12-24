import { getCar } from '../game/car/carData';
import { getFinish } from '../game/car/paints';
import { upgradeCost, UPGRADES } from '../game/car/upgrades';
import { continuePrice } from '../game/continues';
import { LEVELS } from '../game/levels';
import { coinPlaces } from '../game/world/track';
import { cleanProgress, freshProgress, MAX_BANK, mergeSave } from './progress';
import type { RaceCarryClaim, RaceItem, RaceProgress, RaceRunClaim } from './types';

// Coins, by the rules the server counts them with (server/src/race-coins.ts) and the device previews them with
// (storage.ts). The server owns every player's balance: it counts the coins of the runs a save brings, once
// each and at most what the run's road holds, and charges what the save bought at these prices.
// Pure data, no browser or Node APIs.

/** Coins from runs the server didn't see (played offline) it counts in any OFFLINE_WINDOW_MS: the rest waits. */
export const OFFLINE_ALLOWANCE = 70_000;
export const OFFLINE_WINDOW_MS = 7 * 24 * 3600 * 1000;
/**
 * Coins from before the server kept them (a guest's, mostly) it counts for an account in all, on top of that. From
 * CARRIED_UNTIL on, any still to come are counted like those of offline runs.
 */
export const CARRIED_ALLOWANCE = 300_000;
export const CARRIED_UNTIL = Date.UTC(2027, 3, 1);
/** Runs one save brings at most (the others go with the next save), and carried coins. */
export const MAX_CLAIMS = 100;
export const MAX_CARRIED = 5;
/** Stunt bonuses a run can count: at most this many coins a second, and a meter (plus a little for very short runs). */
export const BONUS_PER_SECOND = 60;
export const BONUS_PER_METER = 3;
export const BONUS_SHORT_RUN = 100;
/** How far past a run's distance its coins may lie: the car's nose and wheels reach ahead of the point measured. */
export const COIN_REACH = 15;
/** Times one run can be carried on: the price doubles each time, so after this many it's more than a wallet holds. */
export const MAX_CONTINUES = 20;

/** A claim's key, made by the device (any 8 to 64 letters, digits, - and _). */
export const CLAIM_KEY_RE = /^[A-Za-z0-9_-]{8,64}$/;
/** A guest's id: 32 hex digits, made by the device and kept there. */
export const GUEST_KEY_RE = /^[0-9a-f]{32}$/;

// ---------------------------------------------------------------- what a run can bring

/** Total value per track (seed and length), and where each coin lies, for coinCap. */
const layouts = new Map<string, { x: number[]; total: number[] }>();

/** The coins on a road (see Track.layout) up to `distance` meters from the start, and a little past it. */
export function coinCap(track: { seed: number; length: number }, distance: number): number {
  const id = `${track.seed}:${track.length}`;
  let layout = layouts.get(id);
  if (!layout) {
    if (layouts.size >= 500) layouts.clear();
    layout = { x: [], total: [] };
    let sum = 0;
    for (const c of coinPlaces(track.seed, track.length)) {
      sum += c.value;
      layout.x.push(c.x);
      layout.total.push(sum);
    }
    layouts.set(id, layout);
  }
  const limit = distance + COIN_REACH;
  let lo = 0;
  let hi = layout.x.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (layout.x[mid] <= limit) lo = mid + 1;
    else hi = mid;
  }
  return lo === 0 ? 0 : layout.total[lo - 1];
}

/** The most a run can earn from flips and air time in `seconds` over `distance` meters. */
export const bonusCap = (seconds: number, distance: number): number => Math.floor(Math.max(0, Math.min(BONUS_PER_SECOND * seconds, BONUS_PER_METER * distance + BONUS_SHORT_RUN)));

/** What a run counts for: its coins and bonuses, each no more than its road and its time allow. */
export const runValue = (track: { seed: number; length: number }, distance: number, seconds: number, coins: number, bonus: number): number =>
  Math.min(Math.max(0, Math.floor(coins)), coinCap(track, distance)) + Math.min(Math.max(0, Math.floor(bonus)), bonusCap(seconds, distance));

/** What carrying a run on has cost: `at` is where it had ended each time (RaceRunClaim.continues), in meters. */
export const continuesCost = (at: number[] = []): number => at.reduce((sum, distance, times) => sum + continuePrice(distance, times), 0);

// ---------------------------------------------------------------- what a save bought

const levelPrice = (id: string): number => LEVELS.find((l) => l.id === id)?.price ?? 0;

/**
 * What `after` has that `before` hasn't, each at the game's price: cars, the game's levels, each upgrade step
 * and paint finishes. The free level pick costs nothing, so it isn't listed. Players' levels are bought on the
 * server (POST /api/race/levels/:id/unlock), never in a save.
 */
export function itemsBetween(beforeRaw: RaceProgress, afterRaw: RaceProgress): RaceItem[] {
  const before = cleanProgress(beforeRaw);
  const after = cleanProgress(afterRaw);
  const items: RaceItem[] = [];
  for (const car of after.owned) {
    if (!before.owned.includes(car)) items.push({ kind: 'car', car, price: getCar(car).cls.price });
  }
  for (const level of after.levels) {
    if (before.levels.includes(level)) continue;
    const free = level === after.freeLevel && before.freeLevel === null;
    if (!free) items.push({ kind: 'level', level, price: levelPrice(level) });
  }
  for (const [car, ups] of Object.entries(after.upgrades)) {
    const cls = getCar(car).cls;
    for (const u of UPGRADES) {
      for (let level = before.upgrades[car]?.[u.id] ?? 0; level < (ups[u.id] ?? 0); level++) {
        items.push({ kind: 'upgrade', car, upgrade: u.id, level: level + 1, price: upgradeCost(cls, level) });
      }
    }
  }
  for (const [car, list] of Object.entries(after.finishes)) {
    for (const finish of list) {
      if (!(before.finishes[car] ?? []).includes(finish)) items.push({ kind: 'finish', car, finish, price: getFinish(finish).price });
    }
  }
  return items;
}

export const itemsCost = (items: RaceItem[]): number => items.reduce((sum, i) => sum + i.price, 0);

const KIND_ORDER: Record<RaceItem['kind'], number> = { car: 0, level: 1, upgrade: 2, finish: 3 };

/**
 * Pays for what a save bought out of `bank`: cars first, then levels, upgrades and finishes, the cheapest first
 * within each. What doesn't fit is refused, and so is what needs something refused (a refused car's upgrades and
 * finishes, the upgrade steps above a refused one).
 */
export function payFor(bank: number, items: RaceItem[]): { kept: RaceItem[]; refused: RaceItem[]; spent: number } {
  const sorted = [...items].sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || a.price - b.price || (a.kind === 'upgrade' && b.kind === 'upgrade' ? a.level - b.level : 0));
  const kept: RaceItem[] = [];
  const refused: RaceItem[] = [];
  const refusedCars = new Set<string>();
  const refusedSteps = new Set<string>();
  let left = Math.max(0, bank);
  for (const item of sorted) {
    const blocked =
      ((item.kind === 'upgrade' || item.kind === 'finish') && refusedCars.has(item.car)) || (item.kind === 'upgrade' && refusedSteps.has(`${item.car}:${item.upgrade}`));
    if (!blocked && item.price <= left) {
      left -= item.price;
      kept.push(item);
      continue;
    }
    refused.push(item);
    if (item.kind === 'car') refusedCars.add(item.car);
    if (item.kind === 'upgrade') refusedSteps.add(`${item.car}:${item.upgrade}`);
  }
  return { kept, refused, spent: Math.max(0, bank) - left };
}

/** `progress` without the refused items; the car and level chosen fall back to `fallback`'s when theirs went. */
export function withoutItems(raw: RaceProgress, refused: RaceItem[], fallback: RaceProgress): RaceProgress {
  const p = cleanProgress(raw);
  if (refused.length === 0) return p;
  const cars = new Set<string>();
  const levels = new Set<string>();
  const upgrades: RaceProgress['upgrades'] = Object.fromEntries(Object.entries(p.upgrades).map(([car, ups]) => [car, { ...ups }]));
  const finishes: RaceProgress['finishes'] = Object.fromEntries(Object.entries(p.finishes).map(([car, list]) => [car, [...list]]));
  for (const item of refused) {
    if (item.kind === 'car') cars.add(item.car);
    else if (item.kind === 'level') levels.add(item.level);
    else if (item.kind === 'upgrade') {
      const ups = upgrades[item.car];
      if (ups) ups[item.upgrade] = Math.min(ups[item.upgrade] ?? 0, item.level - 1);
    } else {
      finishes[item.car] = (finishes[item.car] ?? []).filter((f) => f !== item.finish);
    }
  }
  const owned = p.owned.filter((id) => !cars.has(id));
  return cleanProgress({
    ...p,
    owned,
    selected: owned.includes(p.selected) ? p.selected : fallback.selected,
    levels: p.levels.filter((id) => !levels.has(id)),
    level: levels.has(p.level) ? fallback.level : p.level,
    upgrades,
    finishes,
  });
}

// ---------------------------------------------------------------- the device's preview

/** Claims as the device keeps them: `left` is what is still to come of one the server has counted a part of (RaceWaiting). */
export interface KeptRun extends RaceRunClaim {
  left?: number;
}
export interface KeptCarry extends RaceCarryClaim {
  left?: number;
}

/** A run's coins as the device banked them, after what carrying it on cost (the server may count fewer: see runValue). */
export const claimValue = (c: KeptRun): number => c.left ?? c.coins + c.bonus - continuesCost(c.continues);

/**
 * The coins the device shows: the server's balance (`server`, the copy last synced; none for a guest), plus the
 * runs and carried coins it hasn't counted yet, minus what was bought since. The server's answer replaces it.
 */
export function previewBank(server: RaceProgress | null, local: RaceProgress, claims: KeptRun[], carried: KeptCarry[]): number {
  const base = server ? cleanProgress(server) : freshProgress();
  const earned = claims.reduce((sum, c) => sum + claimValue(c), 0) + carried.reduce((sum, c) => sum + (c.left ?? c.coins), 0);
  const spent = itemsCost(itemsBetween(base, mergeSave(base, local)));
  return Math.max(0, Math.min(MAX_BANK, base.bank + earned - spent));
}
