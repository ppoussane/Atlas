import { ARGHAVAN, CITY_NIGHT, DESERT_CITY, DEYLAMAN, ISFAHAN, JUNGLE, RASHT, SEASIDE, SHIRAZ, SKY, TEHRAN, VALLEY, type Theme } from './art/theme';
import { roadGrip, type LevelDef } from './levels';
import type { TrackSpec } from './world/track';

// Levels made by players from a handful of settings: one of the game's places, and how the road behaves.
// A level is tiny (the track comes from a seed), so it is stored as these settings. Pure data, shared by the
// game and the server, which cleans every level it is sent with the same rules.

/** The places a player's level can be in (the built-in levels' scenery). */
export const LEVEL_THEMES: Theme[] = [VALLEY, TEHRAN, RASHT, ARGHAVAN, ISFAHAN, SHIRAZ, DEYLAMAN, CITY_NIGHT, SEASIDE, DESERT_CITY, JUNGLE, SKY];

export type Gravity = 'low' | 'normal' | 'high';

export interface UserLevelSettings {
  /** A theme id from LEVEL_THEMES. */
  theme: string;
  /** The road's shape: the same seed gives every player the same hills. */
  seed: number;
  /** Hill height (1 = normal). */
  hills: number;
  /** Small bumps (1 = normal). */
  bumps: number;
  /** Hill length: above 1 longer, gentler waves; below 1 short, steep ones. */
  waves: number;
  /** A steady climb: meters gained per meter driven. */
  climb: number;
  bridges: boolean;
  mud: boolean;
  /** A speed bump every this many meters (0: none). */
  speedBumps: number;
  gravity: Gravity;
}

/** Slider ranges. The lowest hills and bumps match the gentlest built-in levels, so no road is a free ride. */
export const RANGES = {
  hills: { min: 0.6, max: 1.6, step: 0.05 },
  bumps: { min: 0.3, max: 2, step: 0.05 },
  waves: { min: 0.75, max: 1.6, step: 0.05 },
  climb: { min: 0, max: 0.09, step: 0.005 },
} as const;

export const SPEED_BUMP_OPTIONS = [0, 300, 500, 800] as const;
export const GRAVITIES: { id: Gravity; name: string; factor: number }[] = [
  { id: 'low', name: 'Low', factor: 0.6 },
  { id: 'normal', name: 'Normal', factor: 1 },
  { id: 'high', name: 'High', factor: 1.2 },
];

/** What a player's level may cost to open, in coins. Every player's level costs something. */
export const LEVEL_PRICES = [100, 200, 300, 500, 800, 1200, 2000] as const;
export const DEFAULT_PRICE = 300;
/** The share of each unlock's coins that goes to the level's creator (the rest leaves the game). */
export const CREATOR_SHARE = 0.5;

export const NAME_MIN = 3;
export const NAME_MAX = 32;
/** Letters of any alphabet (Persian too, with the zero-width non-joiner), digits, spaces and a little punctuation. */
const NAME_RE = /^[\p{L}\p{M}\p{N}‌ '’.,!&()\-:]+$/u;

export const MAX_SEED = 2_147_483_646;

export const DEFAULT_SETTINGS: UserLevelSettings = {
  theme: VALLEY.id,
  seed: 1,
  hills: 1,
  bumps: 1,
  waves: 1,
  climb: 0,
  bridges: false,
  mud: false,
  speedBumps: 0,
  gravity: 'normal',
};

export const themeById = (id: string): Theme | null => LEVEL_THEMES.find((t) => t.id === id) ?? null;

/** Player levels have ids like "u12" (their number on the server); built-in levels never look like that. */
export const USER_LEVEL_RE = /^u[1-9]\d{0,9}$/;
export const isUserLevelId = (id: string): boolean => USER_LEVEL_RE.test(id);
export const userLevelId = (n: number): string => `u${n}`;
/** The server's number for a player level id, or null. */
export const userLevelNumber = (id: string): number | null => (isUserLevelId(id) ? Number(id.slice(1)) : null);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function stepped(v: unknown, r: { min: number; max: number; step: number }, fallback: number): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  const snapped = Math.round((Math.max(r.min, Math.min(r.max, n)) - r.min) / r.step) * r.step + r.min;
  return Math.round(Math.min(r.max, snapped) * 1000) / 1000;
}

/** Any value as valid settings (numbers clamped to their ranges); null when the place isn't one of the themes. */
export function cleanSettings(raw: unknown): UserLevelSettings | null {
  const s = isObject(raw) ? raw : {};
  const theme = typeof s.theme === 'string' && themeById(s.theme) ? s.theme : null;
  if (!theme) return null;
  const seed = typeof s.seed === 'number' && Number.isInteger(s.seed) && s.seed >= 1 && s.seed <= MAX_SEED ? s.seed : 1;
  const bumps = typeof s.speedBumps === 'number' && (SPEED_BUMP_OPTIONS as readonly number[]).includes(s.speedBumps) ? s.speedBumps : 0;
  const gravity = GRAVITIES.some((g) => g.id === s.gravity) ? (s.gravity as Gravity) : 'normal';
  return {
    theme,
    seed,
    hills: stepped(s.hills, RANGES.hills, 1),
    bumps: stepped(s.bumps, RANGES.bumps, 1),
    waves: stepped(s.waves, RANGES.waves, 1),
    climb: stepped(s.climb, RANGES.climb, 0),
    bridges: s.bridges === true,
    mud: s.mud === true,
    speedBumps: bumps,
    gravity,
  };
}

/** A level name, tidied (spaces collapsed), or null when it's too short, too long or has odd characters. */
export function cleanLevelName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < NAME_MIN || name.length > NAME_MAX || !NAME_RE.test(name)) return null;
  return name;
}

export const isLevelPrice = (n: unknown): n is number => typeof n === 'number' && (LEVEL_PRICES as readonly number[]).includes(n);

/** The road for these settings. */
export function trackFor(s: UserLevelSettings): TrackSpec {
  const theme = themeById(s.theme) ?? VALLEY;
  return {
    seed: s.seed,
    hillHeight: s.hills,
    bumpiness: s.bumps,
    wavelength: s.waves,
    flatStart: 14,
    length: 20000,
    ...(s.climb > 0 ? { climb: s.climb } : {}),
    ...(s.bridges ? { bridges: true } : {}),
    ...(s.mud ? { dirt: true } : {}),
    ...(s.speedBumps > 0 ? { speedBumps: s.speedBumps } : {}),
    grip: roadGrip(theme),
  };
}

const round50 = (v: number) => Math.max(100, Math.round(v / 50) * 50);

/** Star goals from how hard the settings make the road: big hills, steep waves, climbing, mud and slippery places shorten them. */
export function goalsFor(s: UserLevelSettings): [number, number, number] {
  const theme = themeById(s.theme) ?? VALLEY;
  const hard =
    (s.hills - 1) * 0.9 +
    (s.bumps - 1) * 0.22 +
    (1 - s.waves) * 0.6 +
    s.climb * 6 +
    (s.mud ? 0.12 : 0) +
    (s.gravity === 'high' ? 0.15 : s.gravity === 'low' ? -0.05 : 0) +
    (0.95 - roadGrip(theme)) * 0.8;
  const f = Math.max(0.6, Math.min(1.3, 1 - hard * 0.45));
  return [round50(500 * f), round50(1000 * f), round50(2000 * f)];
}

/** A few words on what makes the level different, for its card. */
export function featureOf(s: UserLevelSettings): string {
  const bits: string[] = [];
  if (s.gravity !== 'normal') bits.push(s.gravity === 'low' ? 'Low gravity' : 'High gravity');
  if (s.hills >= 1.3) bits.push('Huge hills');
  else if (s.hills <= 0.75) bits.push('Low hills');
  if (s.climb >= 0.04) bits.push('Long climb');
  if (s.waves <= 0.85) bits.push('Steep waves');
  if (s.bumps >= 1.5) bits.push('Very bumpy');
  else if (s.bumps <= 0.45) bits.push('Smooth road');
  if (s.mud) bits.push('Mud');
  if (s.bridges) bits.push('Bridges');
  if (s.speedBumps > 0) bits.push('Speed bumps');
  return bits.slice(0, 3).join(', ') || 'Rolling hills';
}

/** How a player's level is described to the game (see LevelDef). */
export interface UserLevelSource {
  id: string;
  name: string;
  creator: string;
  price: number;
  settings: UserLevelSettings;
}

export function userLevelDef(l: UserLevelSource): LevelDef {
  const theme = themeById(l.settings.theme) ?? VALLEY;
  const g = GRAVITIES.find((x) => x.id === l.settings.gravity) ?? GRAVITIES[1];
  return {
    id: l.id,
    name: l.name,
    place: theme.name,
    theme,
    price: l.price,
    feature: featureOf(l.settings),
    track: trackFor(l.settings),
    goals: goalsFor(l.settings),
    ...(g.factor !== 1 ? { gravity: Math.round(theme.gravity * g.factor * 100) / 100 } : {}),
    creator: l.creator,
  };
}

/** A random seed for a new road. */
export const randomSeed = (): number => 1 + Math.floor(Math.random() * (MAX_SEED - 1));
