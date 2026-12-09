import { ARGHAVAN, CITY_NIGHT, DESERT_CITY, DEYLAMAN, ISFAHAN, JUNGLE, RASHT, SEASIDE, SHIRAZ, SKY, TEHRAN, VALLEY, type Theme } from './art/theme';
import type { TrackSpec } from './world/track';

// Levels: a place, a theme pack, and a track. A level is just data, so adding
// cities is a matter of adding entries here (later: from the admin panel).
// The first level is free, and every player may unlock one more level of their choice for free
// (see unlockLevel in progress.ts); the rest cost coins.

export interface LevelDef {
  id: string;
  name: string;
  place: string; // country or region
  theme: Theme;
  price: number; // coins to unlock (0 = open from the start)
  feature: string; // what makes it play differently
  track: TrackSpec;
  goals: [number, number, number]; // distances for 1, 2 and 3 stars
  /** Gravity in m/s² when it differs from the theme's (players' levels can pick low or high gravity). */
  gravity?: number;
  /** Who made it: a player's username (players' levels only; see userLevels.ts). */
  creator?: string;
}

// Every road starts easy and gets harder the further you drive (see STAGES in track.ts); a level's numbers set its
// character on top of that: hill height, small bumps and how long the waves are.
const track = (seed: number, hillHeight: number, bumpiness: number, wavelength: number, extra: Partial<TrackSpec> = {}): TrackSpec => ({
  seed,
  hillHeight,
  bumpiness,
  wavelength,
  flatStart: 14,
  length: 20000,
  ...extra,
});

/** How grippy a place's road is at its worst (snow) or on a wet day: the road never climbs steeper than that allows. */
export const roadGrip = (t: Theme): number => t.friction * (1 - (t.snow?.grip ?? 0)) * (1 - (t.weather?.wetGrip ?? 0) / 2);

const ALL: LevelDef[] = [
  {
    // The id is the first level's from before it was renamed, so saves and leaderboards stay with it.
    id: 'alps',
    name: 'Jaddeye Shomal',
    place: 'Iran',
    theme: VALLEY,
    price: 0,
    feature: 'Mountain road',
    track: track(20261128, 1, 1, 1),
    goals: [500, 1000, 2000],
  },
  {
    id: 'tehran',
    name: 'Tehran',
    place: 'Iran',
    theme: TEHRAN,
    price: 1000,
    feature: 'Smooth highway',
    track: track(1401, 0.7, 0.35, 1.25),
    goals: [600, 1200, 2400],
  },
  {
    id: 'rasht',
    name: 'Rasht',
    place: 'Iran',
    theme: RASHT,
    price: 1800,
    feature: 'Rain, mud and speed bumps',
    track: track(1402, 0.85, 0.7, 1.05, { dirt: true, speedBumps: 500 }),
    goals: [500, 1000, 2000],
  },
  {
    id: 'arghavan',
    name: 'Arghavan',
    place: 'Iran',
    theme: ARGHAVAN,
    price: 2200,
    feature: 'Purple trees in bloom',
    track: track(1406, 0.9, 0.5, 1.15),
    goals: [500, 1000, 2000],
  },
  {
    id: 'isfahan',
    name: 'Isfahan',
    place: 'Iran',
    theme: ISFAHAN,
    price: 2500,
    feature: 'Old stone bridges',
    track: track(1403, 0.9, 0.45, 1.2, { bridges: true }),
    goals: [500, 1000, 2000],
  },
  {
    id: 'shiraz',
    name: 'Shiraz',
    place: 'Iran',
    theme: SHIRAZ,
    price: 3000,
    feature: 'Flower gardens',
    track: track(1404, 0.95, 0.6, 1.0),
    goals: [450, 900, 1800],
  },
  {
    id: 'deylaman',
    name: 'Deylaman',
    place: 'Iran',
    theme: DEYLAMAN,
    price: 4500,
    feature: 'Climb into the snow',
    track: track(1405, 1.2, 0.9, 0.8, { climb: 0.075 }),
    goals: [450, 900, 1800],
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    place: 'Japan',
    theme: CITY_NIGHT,
    price: 800,
    feature: 'Grippy asphalt',
    track: track(3307, 0.65, 0.35, 1.2),
    goals: [600, 1200, 2400],
  },
  {
    id: 'rio',
    name: 'Rio de Janeiro',
    place: 'Brazil',
    theme: SEASIDE,
    price: 2000,
    feature: 'Soft sand',
    track: track(9121, 0.85, 0.6, 1.1),
    goals: [500, 1000, 2000],
  },
  {
    id: 'dubai',
    name: 'Dubai',
    place: 'United Arab Emirates',
    theme: DESERT_CITY,
    price: 3500,
    feature: 'Long dunes',
    track: track(5150, 1.15, 0.45, 1.5),
    goals: [450, 900, 1800],
  },
  {
    id: 'amazon',
    name: 'Amazon Rainforest',
    place: 'Brazil',
    theme: JUNGLE,
    price: 5000,
    feature: 'Slippery mud',
    track: track(7781, 0.95, 2.0, 0.85),
    goals: [450, 900, 1800],
  },
  {
    id: 'sky',
    name: 'Sky Islands',
    place: 'Above the clouds',
    theme: SKY,
    price: 8000,
    feature: 'Low gravity',
    track: track(4242, 1.35, 0.8, 1.3),
    goals: [500, 1000, 2000],
  },
];

export const LEVELS: LevelDef[] = ALL.map((l) => ({ ...l, track: { ...l.track, grip: roadGrip(l.theme) } }));

export const FIRST_LEVEL = LEVELS[0].id;

/** Players' levels this device knows (from the server, or its saved copy): see net/levels.ts. */
const extra = new Map<string, LevelDef>();

export function registerLevels(defs: LevelDef[]): void {
  for (const d of defs) extra.set(d.id, d);
}

/** The players' levels the game can play now (the signed-in player's own and bought ones): replaces the last set. */
export function setPlayerLevels(defs: LevelDef[]): void {
  extra.clear();
  registerLevels(defs);
}

/** A built-in level or a known player's level, or null. */
export function findLevel(id: string): LevelDef | null {
  return LEVELS.find((l) => l.id === id) ?? extra.get(id) ?? null;
}

export function getLevel(id: string): LevelDef {
  return findLevel(id) ?? LEVELS[0];
}

/** A level being test-driven from the level editor: played instead of the saved level, and nothing is saved. */
let testDrive: LevelDef | null = null;

export function setTestDrive(def: LevelDef | null): void {
  testDrive = def;
}

export const testDriveLevel = (): LevelDef | null => testDrive;

/**
 * A level opened from a shared link that this player can't drive yet: they get one run on it (links.ts). Played
 * instead of the saved level; its coins and best distance count, but the level isn't theirs afterwards.
 */
let trialDrive: LevelDef | null = null;

export function setTrialDrive(def: LevelDef | null): void {
  trialDrive = def;
}

export const trialDriveLevel = (): LevelDef | null => trialDrive;

/** A run for a challenge (net/challenges.ts): its level, and whose distance is the one to beat. */
export interface ChallengeDrive {
  def: LevelDef;
  challengeId: number;
  rival: string;
  target: number;
  /** When the time to beat it runs out (ms). */
  endsAt: number;
}

/**
 * The level of a challenge the player is taking on: played instead of the saved level, even one they haven't unlocked,
 * while the challenge runs. Its coins and best distance count, and the server counts the run towards the challenge.
 */
let challengeDrive: ChallengeDrive | null = null;

export function setChallengeDrive(drive: ChallengeDrive | null): void {
  challengeDrive = drive;
}

export const challengeDriveLevel = (): ChallengeDrive | null => challengeDrive;

export function starsFor(level: LevelDef, distance: number): number {
  return level.goals.filter((g) => distance >= g).length;
}
