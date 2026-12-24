import { CARS, carId, STARTER_CAR } from '../game/car/carData';
import { COLOR_IDS, FINISH_IDS, type FinishId, type PaintChoice } from '../game/car/paints';
import { MAX_LEVEL, UPGRADES, type UpgradeId } from '../game/car/upgrades';
import { FIRST_LEVEL, LEVELS } from '../game/levels';
import { isUserLevelId } from '../game/userLevels';
import type { RaceProgress } from './types';

// Rules for a player's progress, shared by the game and the server: cleaning up a copy that came from
// anywhere (old device saves, request bodies), and merging two copies without losing anything bought or won.
// Pure data, no browser or Node APIs.

export const MAX_BANK = 100_000_000;
export const MAX_DISTANCE = 1_000_000;
/** Best distances kept for players' levels (the most recent ids win when there are more). */
export const MAX_USER_BESTS = 400;

const CAR_IDS = new Set(CARS.map((c) => c.cls.id));
const LEVEL_IDS = new Set(LEVELS.map((l) => l.id));
const UPGRADE_IDS: UpgradeId[] = UPGRADES.map((u) => u.id);

export const freshProgress = (): RaceProgress => ({
  bank: 0,
  selected: STARTER_CAR,
  owned: [STARTER_CAR],
  upgrades: {},
  level: FIRST_LEVEL,
  levels: [FIRST_LEVEL],
  freeLevel: null,
  levelBest: {},
  paints: {},
  finishes: {},
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const unique = (list: string[]): string[] => [...new Set(list)];

const isFinish = (v: unknown): v is FinishId => typeof v === 'string' && (FINISH_IDS as string[]).includes(v);

/**
 * Any value as valid progress: unknown cars, levels, upgrades and paints are dropped, numbers are clamped to whole
 * numbers in range, and the starter car and first level are always there. The first cars' old ids become the
 * Toyotas they are now. Players' levels ("u12") may be selected and have best distances; which of them a player
 * may drive is the server's to say (see net/levels.ts), so they are never in `levels`.
 */
export function cleanProgress(raw: unknown): RaceProgress {
  const p = isObject(raw) ? raw : {};
  const owned = unique([STARTER_CAR, ...strings(p.owned).map(carId).filter((id) => CAR_IDS.has(id))]);
  const freeLevel = typeof p.freeLevel === 'string' && LEVEL_IDS.has(p.freeLevel) && p.freeLevel !== FIRST_LEVEL ? p.freeLevel : null;
  const levels = unique([FIRST_LEVEL, ...strings(p.levels).filter((id) => LEVEL_IDS.has(id)), ...(freeLevel ? [freeLevel] : [])]);

  const upgrades: RaceProgress['upgrades'] = {};
  if (isObject(p.upgrades)) {
    for (const [rawId, lv] of Object.entries(p.upgrades)) {
      const id = carId(rawId);
      if (!owned.includes(id) || !isObject(lv)) continue;
      const out: Partial<Record<UpgradeId, number>> = { ...upgrades[id] };
      for (const u of UPGRADE_IDS) {
        const n = Math.max(whole(lv[u], MAX_LEVEL), out[u] ?? 0);
        if (n > 0) out[u] = n;
      }
      if (Object.keys(out).length > 0) upgrades[id] = out;
    }
  }

  const levelBest: Record<string, number> = {};
  if (isObject(p.levelBest)) {
    for (const id of LEVEL_IDS) {
      const n = whole(p.levelBest[id], MAX_DISTANCE);
      if (n > 0) levelBest[id] = n;
    }
    const mine = Object.keys(p.levelBest).filter(isUserLevelId).slice(-MAX_USER_BESTS);
    for (const id of mine) {
      const n = whole(p.levelBest[id], MAX_DISTANCE);
      if (n > 0) levelBest[id] = n;
    }
  }

  const finishes: RaceProgress['finishes'] = {};
  if (isObject(p.finishes)) {
    for (const [rawId, list] of Object.entries(p.finishes)) {
      const id = carId(rawId);
      if (!owned.includes(id)) continue;
      const got = unique([...(finishes[id] ?? []), ...strings(list).filter(isFinish)]).filter((f) => f !== 'gloss') as FinishId[];
      if (got.length > 0) finishes[id] = got;
    }
  }
  const paints: RaceProgress['paints'] = {};
  if (isObject(p.paints)) {
    for (const [rawId, v] of Object.entries(p.paints)) {
      const id = carId(rawId);
      if (!owned.includes(id) || !isObject(v)) continue;
      const color = typeof v.color === 'string' && COLOR_IDS.includes(v.color) ? v.color : null;
      const finish = isFinish(v.finish) && (v.finish === 'gloss' || finishes[id]?.includes(v.finish)) ? v.finish : null;
      if (color && finish && !(color === 'factory' && finish === 'gloss')) paints[id] = { color, finish } satisfies PaintChoice;
    }
  }

  const selected = typeof p.selected === 'string' ? carId(p.selected) : STARTER_CAR;
  return {
    bank: whole(p.bank, MAX_BANK),
    selected: owned.includes(selected) ? selected : STARTER_CAR,
    owned,
    upgrades,
    level: typeof p.level === 'string' && (levels.includes(p.level) || isUserLevelId(p.level)) ? p.level : FIRST_LEVEL,
    levels,
    freeLevel,
    levelBest,
    paints,
    finishes,
  };
}

/** Nothing earned, bought or driven yet. */
export function isFresh(p: RaceProgress): boolean {
  return (
    p.bank === 0 &&
    p.owned.length === 1 &&
    p.levels.length === 1 &&
    p.freeLevel === null &&
    Object.keys(p.upgrades).length === 0 &&
    Object.keys(p.levelBest).length === 0 &&
    Object.keys(p.finishes).length === 0 &&
    Object.keys(p.paints).length === 0
  );
}

/** A copy with object keys in order, so two copies built in a different order compare equal. */
function sortKeys(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeys);
  if (isObject(v)) return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]));
  return v;
}

/** Same content (order of the lists doesn't matter). */
export function sameProgress(a: RaceProgress, b: RaceProgress): boolean {
  const norm = (p: RaceProgress) => {
    const c = cleanProgress(p);
    const finishes = Object.fromEntries(Object.entries(c.finishes).map(([id, f]) => [id, [...f].sort()]));
    return JSON.stringify(sortKeys({ ...c, owned: [...c.owned].sort(), levels: [...c.levels].sort(), finishes }));
  };
  return norm(a) === norm(b);
}

/**
 * The level picked for free on `main` when a different one was picked on `other` already, and `other` doesn't have it:
 * a player gets one free pick, so it's locked again (null: there is none).
 */
export function secondPick(main: RaceProgress, other: RaceProgress): string | null {
  const id = main.freeLevel;
  return id !== null && other.freeLevel !== null && other.freeLevel !== id && !other.levels.includes(id) ? id : null;
}

/**
 * Everything from both copies: the cars and levels unlocked on either, the higher upgrade levels and best
 * distances, and `bank` coins. `main` supplies the selected car and level; `other` (the server's or the
 * account's copy, in every use) the free level pick, if it has one (see secondPick).
 */
function combine(mainRaw: RaceProgress, otherRaw: RaceProgress, bank: number): RaceProgress {
  // Clean both first, so copies from older versions (old car ids) line up.
  const main = cleanProgress(mainRaw);
  const other = cleanProgress(otherRaw);
  const second = secondPick(main, other);
  const upgrades: RaceProgress['upgrades'] = {};
  for (const car of unique([...Object.keys(main.upgrades), ...Object.keys(other.upgrades)])) {
    const a = main.upgrades[car] ?? {};
    const b = other.upgrades[car] ?? {};
    const out: Partial<Record<UpgradeId, number>> = {};
    for (const id of UPGRADE_IDS) {
      const n = Math.max(a[id] ?? 0, b[id] ?? 0);
      if (n > 0) out[id] = n;
    }
    upgrades[car] = out;
  }
  const levelBest: Record<string, number> = { ...other.levelBest };
  for (const [id, d] of Object.entries(main.levelBest)) levelBest[id] = Math.max(d, levelBest[id] ?? 0);
  const finishes: RaceProgress['finishes'] = {};
  for (const car of unique([...Object.keys(main.finishes), ...Object.keys(other.finishes)])) {
    finishes[car] = unique([...(main.finishes[car] ?? []), ...(other.finishes[car] ?? [])]) as FinishId[];
  }
  // Each car keeps the paint job last chosen on `main`, else the other copy's.
  const paints: RaceProgress['paints'] = { ...other.paints, ...main.paints };
  return cleanProgress({
    bank: Math.max(0, bank),
    selected: main.selected,
    owned: unique([...main.owned, ...other.owned]),
    upgrades,
    level: main.level === second ? other.level : main.level,
    levels: unique([...main.levels, ...other.levels]).filter((id) => id !== second),
    freeLevel: other.freeLevel ?? main.freeLevel,
    levelBest,
    paints,
    finishes,
  });
}

/**
 * A guest's progress joins an account (on signing in): everything bought on either is kept, with the account's
 * coins. The guest's coins come along as the runs they played, which the server counts, and what the guest
 * bought is charged then (see net/sync.ts); the device's guest save starts again from zero.
 */
export function addGuest(account: RaceProgress, guest: RaceProgress): RaceProgress {
  return combine(guest, account, cleanProgress(account).bank);
}

/**
 * A device's copy merged into the server's (`stored`), after another device saved: nothing the server has is lost,
 * the copy's choices (car, level, paint jobs) are taken, and so is its free level pick if the server had none.
 * The coins stay the server's.
 */
export function mergeSave(stored: RaceProgress, incoming: RaceProgress): RaceProgress {
  return combine(incoming, stored, cleanProgress(stored).bank);
}

/**
 * A save the server takes in, made from its own copy (`stored`): merged the same way, so a save can't sell anything
 * back, but with the save's own paint jobs (one taken off again is gone from it). What it costs and what its runs
 * bring, the server counts itself (server/src/race-coins.ts).
 */
export function takeSave(stored: RaceProgress, incoming: RaceProgress): RaceProgress {
  return cleanProgress({ ...mergeSave(stored, incoming), paints: cleanProgress(incoming).paints });
}

/**
 * The server answered `saved` to the save `sent`: its coins, and only what it could pay for. `now` is this
 * device's copy, which may have changed while the save was on its way. The answer is taken, with those later
 * changes on top: what was bought since, and the coins earned or spent since.
 */
export function afterSave(savedRaw: RaceProgress, sentRaw: RaceProgress, nowRaw: RaceProgress): RaceProgress {
  const saved = cleanProgress(savedRaw);
  const sent = cleanProgress(sentRaw);
  const now = cleanProgress(nowRaw);
  if (sameProgress(now, sent)) return saved;
  const added = <T>(after: T[], before: T[]) => after.filter((x) => !before.includes(x));
  const upgrades: RaceProgress['upgrades'] = {};
  for (const car of unique([...Object.keys(saved.upgrades), ...Object.keys(now.upgrades)])) {
    const out: Partial<Record<UpgradeId, number>> = {};
    for (const id of UPGRADE_IDS) {
      const later = now.upgrades[car]?.[id] ?? 0;
      // Bought further while the save was out: keep it (any step the server refused is asked for again).
      const n = Math.max(saved.upgrades[car]?.[id] ?? 0, later > (sent.upgrades[car]?.[id] ?? 0) ? later : 0);
      if (n > 0) out[id] = n;
    }
    upgrades[car] = out;
  }
  const finishes: RaceProgress['finishes'] = {};
  for (const car of unique([...Object.keys(saved.finishes), ...Object.keys(now.finishes)])) {
    finishes[car] = unique([...(saved.finishes[car] ?? []), ...added(now.finishes[car] ?? [], sent.finishes[car] ?? [])]) as FinishId[];
  }
  const levelBest: Record<string, number> = { ...saved.levelBest };
  for (const [id, d] of Object.entries(now.levelBest)) levelBest[id] = Math.max(d, levelBest[id] ?? 0);
  const owned = unique([...saved.owned, ...added(now.owned, sent.owned)]);
  const levels = unique([...saved.levels, ...added(now.levels, sent.levels)]);
  return cleanProgress({
    bank: Math.max(0, saved.bank + (now.bank - sent.bank)),
    // (The car or level chosen may be one the server refused.)
    selected: owned.includes(now.selected) ? now.selected : saved.selected,
    owned,
    upgrades,
    level: levels.includes(now.level) || isUserLevelId(now.level) ? now.level : saved.level,
    levels,
    freeLevel: saved.freeLevel ?? now.freeLevel,
    levelBest,
    paints: now.paints,
    finishes,
  });
}
