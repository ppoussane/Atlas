import { CITY_NIGHT, DESERT_CITY, DEYLAMAN, ISFAHAN, JUNGLE, RASHT, SEASIDE, SHIRAZ, SKY, TEHRAN, VALLEY, type Theme } from './art/theme';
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
  difficulty: 1 | 2 | 3;
  feature: string; // what makes it play differently
  track: TrackSpec;
  goals: [number, number, number]; // distances for 1, 2 and 3 stars
}

const track = (
  seed: number,
  hillHeight: number,
  bumpiness: number,
  rampLength: number,
  wavelength: number,
  extra: Partial<TrackSpec> = {},
): TrackSpec => ({
  seed,
  hillHeight,
  bumpiness,
  rampLength,
  wavelength,
  flatStart: 14,
  length: 20000,
  ...extra,
});

export const LEVELS: LevelDef[] = [
  {
    // The id is the first level's from before it was renamed, so saves and leaderboards stay with it.
    id: 'alps',
    name: 'Jaddeye Shomal',
    place: 'Iran',
    theme: VALLEY,
    price: 0,
    difficulty: 1,
    feature: 'Mountain road',
    track: track(20261128, 1, 1, 1200, 1),
    goals: [500, 1000, 2000],
  },
  {
    id: 'tehran',
    name: 'Tehran',
    place: 'Iran',
    theme: TEHRAN,
    price: 1000,
    difficulty: 1,
    feature: 'Smooth highway',
    track: track(1401, 0.7, 0.35, 1400, 1.25),
    goals: [600, 1200, 2400],
  },
  {
    id: 'rasht',
    name: 'Rasht',
    place: 'Iran',
    theme: RASHT,
    price: 1800,
    difficulty: 2,
    feature: 'Rain, mud and speed bumps',
    track: track(1402, 0.85, 0.7, 1200, 1.05, { dirt: true, speedBumps: 500 }),
    goals: [500, 1000, 2000],
  },
  {
    id: 'isfahan',
    name: 'Isfahan',
    place: 'Iran',
    theme: ISFAHAN,
    price: 2500,
    difficulty: 2,
    feature: 'Old stone bridges',
    track: track(1403, 0.9, 0.45, 1100, 1.2, { bridges: true }),
    goals: [500, 1000, 2000],
  },
  {
    id: 'shiraz',
    name: 'Shiraz',
    place: 'Iran',
    theme: SHIRAZ,
    price: 3000,
    difficulty: 2,
    feature: 'Flower gardens',
    track: track(1404, 0.95, 0.6, 1000, 1.0),
    goals: [450, 900, 1800],
  },
  {
    id: 'deylaman',
    name: 'Deylaman',
    place: 'Iran',
    theme: DEYLAMAN,
    price: 4500,
    difficulty: 3,
    feature: 'Climb the hills',
    track: track(1405, 1.2, 0.9, 700, 0.8, { climb: 0.075 }),
    goals: [350, 700, 1400],
  },
  {
    id: 'tokyo',
    name: 'Tokyo',
    place: 'Japan',
    theme: CITY_NIGHT,
    price: 800,
    difficulty: 1,
    feature: 'Grippy asphalt',
    track: track(3307, 0.65, 0.35, 1500, 1.2),
    goals: [600, 1200, 2400],
  },
  {
    id: 'rio',
    name: 'Rio de Janeiro',
    place: 'Brazil',
    theme: SEASIDE,
    price: 2000,
    difficulty: 2,
    feature: 'Soft sand',
    track: track(9121, 0.85, 0.6, 1200, 1.1),
    goals: [500, 1000, 2000],
  },
  {
    id: 'dubai',
    name: 'Dubai',
    place: 'United Arab Emirates',
    theme: DESERT_CITY,
    price: 3500,
    difficulty: 2,
    feature: 'Long dunes',
    track: track(5150, 1.15, 0.45, 1000, 1.5),
    goals: [450, 900, 1800],
  },
  {
    id: 'amazon',
    name: 'Amazon Rainforest',
    place: 'Brazil',
    theme: JUNGLE,
    price: 5000,
    difficulty: 3,
    feature: 'Slippery mud',
    track: track(7781, 0.95, 2.0, 900, 0.85),
    goals: [400, 800, 1600],
  },
  {
    id: 'sky',
    name: 'Sky Islands',
    place: 'Above the clouds',
    theme: SKY,
    price: 8000,
    difficulty: 3,
    feature: 'Low gravity',
    track: track(4242, 1.35, 0.8, 900, 1.3),
    goals: [500, 1000, 2000],
  },
];

export const FIRST_LEVEL = LEVELS[0].id;

export function getLevel(id: string): LevelDef {
  return LEVELS.find((l) => l.id === id) ?? LEVELS[0];
}

export function starsFor(level: LevelDef, distance: number): number {
  return level.goals.filter((g) => distance >= g).length;
}
