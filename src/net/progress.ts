import { CARS, carId, STARTER_CAR } from '../game/car/carData';
import { MAX_LEVEL, UPGRADES, type UpgradeId } from '../game/car/upgrades';
import { FIRST_LEVEL, LEVELS } from '../game/levels';
import type { RaceProgress } from './types';

// Rules for a player's progress, shared by the game and the server: cleaning up a copy that came from
// anywhere (old device saves, request bodies), and merging two copies without losing anything bought or won.
// Pure data, no browser or Node APIs.

export const MAX_BANK = 100_000_000;
export const MAX_DISTANCE = 1_000_000;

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
});

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const whole = (v: unknown, max: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
const unique = (list: string[]): string[] => [...new Set(list)];

/**
 * Any value as valid progress: unknown cars, levels and upgrades are dropped, numbers are clamped to whole
 * numbers in range, and the starter car and first level are always there. The first cars' old ids become the
 * Toyotas they are now.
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
  }

  const selected = typeof p.selected === 'string' ? carId(p.selected) : STARTER_CAR;
  return {
    bank: whole(p.bank, MAX_BANK),
    selected: owned.includes(selected) ? selected : STARTER_CAR,
    owned,
    upgrades,
    level: typeof p.level === 'string' && levels.includes(p.level) ? p.level : FIRST_LEVEL,
    levels,
    freeLevel,
    levelBest,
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
    Object.keys(p.levelBest).length === 0
  );
}

/** Same content (order of the lists doesn't matter). */
export function sameProgress(a: RaceProgress, b: RaceProgress): boolean {
  const norm = (p: RaceProgress) => {
    const c = cleanProgress(p);
    return JSON.stringify({ ...c, owned: [...c.owned].sort(), levels: [...c.levels].sort() });
  };
  return norm(a) === norm(b);
}

/**
 * Everything from both copies: the cars and levels unlocked on either, the higher upgrade levels and best
 * distances, and `bank` coins. `main` supplies the selected car and level.
 */
function combine(mainRaw: RaceProgress, otherRaw: RaceProgress, bank: number): RaceProgress {
  // Clean both first, so copies from older versions (old car ids) line up.
  const main = cleanProgress(mainRaw);
  const other = cleanProgress(otherRaw);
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
  return cleanProgress({
    bank: Math.max(0, bank),
    selected: main.selected,
    owned: unique([...main.owned, ...other.owned]),
    upgrades,
    level: main.level,
    levels: unique([...main.levels, ...other.levels]),
    // Picked on either device: the free pick is used. (Two different picks made offline both stay unlocked.)
    freeLevel: main.freeLevel ?? other.freeLevel,
    levelBest,
  });
}

/**
 * A guest's progress joins an account (on signing in): both wallets add up and everything bought on either
 * is kept. The device's guest save starts again from zero afterwards, so nothing is counted twice.
 */
export function addGuest(account: RaceProgress, guest: RaceProgress): RaceProgress {
  return combine(guest, account, account.bank + guest.bank);
}

/**
 * Another device saved since `base`, the copy this device last synced. Keeps what both devices bought,
 * and adds this device's coin change (earned minus spent since `base`) to the server's coins.
 */
export function rebase(server: RaceProgress, local: RaceProgress, base: RaceProgress): RaceProgress {
  return combine(local, server, server.bank + (local.bank - base.bank));
}
