// A theme pack: everything that makes a place look and feel different.
// Levels pick a theme; several levels can share one.

import type { SnowSpec } from '../world/snow';

export type LayerKind = 'mountains' | 'hills' | 'city' | 'canopy' | 'sea' | 'islands' | 'cloudsea' | 'stars' | 'landmark' | 'village';

/** Famous buildings drawn in the background of a city (see landmarks.ts). */
export type LandmarkId = 'azadi' | 'milad' | 'rasht-hall' | 'sio-se-pol' | 'naqsh' | 'persepolis';

export interface BackdropLayer {
  kind: LayerKind;
  top: string; // colour near the top / ridge
  bottom: string; // colour at the base
  heightFrac: number; // layer height, as a fraction of screen height
  baseFrac: number; // screen y of the layer's base, as a fraction of screen height
  px: number; // horizontal parallax (0 = fixed, 1 = moves with the world)
  py: number; // vertical parallax
  seed: number;
  snow?: boolean; // mountains: snowy peaks
  trees?: string; // hills: tiny round trees on the ridge
  palms?: string; // hills: tiny palm trees on the ridge
  windows?: string[]; // city: lit window colours
  windowChance?: number; // city: share of windows that are lit
  roofs?: ('flat' | 'antenna' | 'spire' | 'dome' | 'stepped')[]; // city
  accent?: string; // sea: wave highlights; islands: grass; city: neon signs
  landmark?: LandmarkId; // landmark: which one
  at?: number; // landmark: where it stands at the start, as a fraction of the screen width
  cypress?: string; // hills: tall thin cypress trees on the ridge
  houses?: string; // hills: little houses on the ridge (roof colour)
  flowers?: string[]; // hills: the slopes are covered in flowers of these colours
}

export type Surface = 'grass' | 'asphalt' | 'sand' | 'cloud';

export interface GroundStyle {
  surface: Surface;
  top: number;
  topLight: number;
  topDark: number;
  line?: number; // asphalt lane markings
  layers: { from: number; to: number | null; color: number }[]; // underground bands, meters below the surface
  specks: number[]; // pebbles, shells...
  flowers?: number[];
  flowerCount?: number; // most flowers per 16 m of ground (default 5)
  petals?: number[]; // fallen blossom lying on the road
}

/**
 * Trees on the near side of the road, drawn in front of the car: with the ones behind the road, the car drives
 * between two rows of trees. They stand a little lower (the near verge) and look bigger, being closer.
 */
export interface FrontRow {
  props: Record<string, number>;
  /** About one tree every this many meters... */
  every: number;
  /** ...and never two closer than this. */
  gap: number;
  /** Share of the places that get a tree (default 1). */
  chance?: number;
  /** Size compared with the same tree behind the road. */
  scale: [number, number];
  /** How far below the road their roots are (meters). */
  drop: number;
}

/** Changing weather: how often each kind comes up, and how wet roads lose grip. */
export interface WeatherSpec {
  /** Relative chance of each spell of weather. */
  odds: { sunny: number; cloudy: number; rain: number; storm: number };
  /** The weather at the start lights. */
  start: 'sunny' | 'cloudy' | 'rain' | 'storm';
  /** Grip lost on a fully wet road (0.2 = 20% less). */
  wetGrip: number;
}

export interface Theme {
  id: string;
  name: string;
  sky: string[]; // gradient stops, top to horizon
  sun: { x: number; y: number; core: string; glow: string; size?: number; moon?: boolean };
  cloudCount: number;
  cloudColors?: [string, string]; // [light, shade]
  layers: BackdropLayer[];
  ground: GroundStyle;
  props: Record<string, number>; // prop texture -> how often it appears
  propGap?: [number, number]; // meters between props (default 3 to 12)
  dust: 'dust' | 'sand' | 'mud' | 'cloudpuff' | 'smoke'; // particle texture kicked up by the wheels
  gravity: number; // m/s^2
  friction: number; // ground grip
  weather?: WeatherSpec;
  /** Snow that comes with the distance driven (see world/snow.ts). */
  snow?: SnowSpec;
  /** A row of trees in front of the road. */
  front?: FrontRow;
}

export const VALLEY: Theme = {
  id: 'valley',
  name: 'Mountain road',
  sky: ['#2f8fdc', '#7cc6fa', '#d6f0ff', '#fdf6e3'],
  sun: { x: 0.8, y: 0.2, core: '#fffdf0', glow: 'rgba(255, 233, 160, 0.55)' },
  cloudCount: 7,
  layers: [
    { kind: 'mountains', top: '#d3e2f4', bottom: '#a9c2df', heightFrac: 0.42, baseFrac: 0.66, snow: true, px: 0.035, py: 0.02, seed: 11 },
    { kind: 'mountains', top: '#9cc0d2', bottom: '#7ea7b8', heightFrac: 0.3, baseFrac: 0.68, px: 0.09, py: 0.045, seed: 23 },
    { kind: 'hills', top: '#8ccb7c', bottom: '#5c9d55', heightFrac: 0.2, baseFrac: 0.7, trees: '#4b8746', px: 0.2, py: 0.09, seed: 37 },
  ],
  ground: {
    surface: 'grass',
    top: 0x67bd45,
    topLight: 0xa8e46c,
    topDark: 0x3c8a33,
    layers: [
      { from: 0.26, to: null, color: 0x9b6533 },
      { from: 1.35, to: 1.7, color: 0x84552b },
      { from: 2.6, to: null, color: 0x84552b },
      { from: 3.55, to: 3.95, color: 0x6b4423 },
      { from: 5.1, to: null, color: 0x6b4423 },
    ],
    specks: [0xb47d48, 0x7a4c24, 0xc69060, 0x8e5d31],
    flowers: [0xffffff, 0xffe066, 0xff8fab, 0xb5a7ff],
  },
  props: { tree: 3, tree2: 2, pine: 2, bush: 3, rock: 1 },
  front: { props: { tree: 3, tree2: 2, pine: 2 }, every: 17, gap: 7, chance: 0.9, scale: [1.15, 1.45], drop: 0.9 },
  dust: 'dust',
  gravity: 12,
  friction: 0.9,
};

export const CITY_NIGHT: Theme = {
  id: 'city-night',
  name: 'City at night',
  sky: ['#0a0f2c', '#18224f', '#36357a', '#7c4f92'],
  sun: { x: 0.78, y: 0.18, core: '#f4f2ff', glow: 'rgba(180, 190, 255, 0.35)', size: 0.4, moon: true },
  cloudCount: 0,
  layers: [
    { kind: 'stars', top: '#ffffff', bottom: '#ffffff', heightFrac: 0.62, baseFrac: 0.62, px: 0.01, py: 0.005, seed: 5 },
    {
      kind: 'city',
      top: '#2b3164',
      bottom: '#22285a',
      heightFrac: 0.44,
      baseFrac: 0.68,
      windows: ['#ffd27a'],
      windowChance: 0.14,
      roofs: ['antenna', 'spire', 'flat', 'flat'],
      px: 0.035,
      py: 0.02,
      seed: 41,
    },
    {
      kind: 'city',
      top: '#1f2449',
      bottom: '#1a1e3e',
      heightFrac: 0.36,
      baseFrac: 0.72,
      windows: ['#ffe08a', '#fff1c4'],
      windowChance: 0.26,
      roofs: ['flat', 'antenna', 'stepped'],
      px: 0.09,
      py: 0.045,
      seed: 43,
    },
    {
      kind: 'city',
      top: '#151935',
      bottom: '#11142c',
      heightFrac: 0.26,
      baseFrac: 0.76,
      windows: ['#ffe08a', '#7ff3ff', '#ff8ad8'],
      windowChance: 0.34,
      roofs: ['flat', 'flat', 'antenna'],
      accent: '#ff4fd8',
      px: 0.2,
      py: 0.09,
      seed: 47,
    },
  ],
  ground: {
    surface: 'asphalt',
    top: 0x3b3e47,
    topLight: 0x8a8f9c,
    topDark: 0x24262c,
    line: 0xf4f1e6,
    layers: [
      { from: 0.36, to: null, color: 0x5a5660 },
      { from: 1.1, to: 1.35, color: 0x4b4851 },
      { from: 2.3, to: null, color: 0x403d46 },
      { from: 4.2, to: null, color: 0x35323b },
    ],
    specks: [0x726e78, 0x2e2c33],
  },
  props: { lamp: 4, building: 3, building2: 2, cone: 1, hydrant: 1 },
  dust: 'smoke',
  gravity: 12,
  friction: 1.05,
};

export const SEASIDE: Theme = {
  id: 'seaside',
  name: 'Seaside',
  sky: ['#1f8fe0', '#5cc0f5', '#bde9ff', '#fff3d6'],
  sun: { x: 0.24, y: 0.18, core: '#fffdf0', glow: 'rgba(255, 238, 170, 0.55)' },
  cloudCount: 5,
  layers: [
    { kind: 'mountains', top: '#a4cbb8', bottom: '#86b3a0', heightFrac: 0.36, baseFrac: 0.6, px: 0.03, py: 0.02, seed: 61 },
    { kind: 'sea', top: '#5cbcf0', bottom: '#1d76c2', heightFrac: 0.12, baseFrac: 0.68, accent: '#e2f6ff', px: 0.06, py: 0.03, seed: 63 },
    { kind: 'hills', top: '#f5dfa6', bottom: '#e4c482', heightFrac: 0.09, baseFrac: 0.72, palms: '#4f8f4a', px: 0.2, py: 0.09, seed: 67 },
  ],
  ground: {
    surface: 'sand',
    top: 0xf0d595,
    topLight: 0xfbeac0,
    topDark: 0xd8b36b,
    layers: [
      { from: 0.3, to: null, color: 0xe3c07d },
      { from: 1.2, to: 1.5, color: 0xd5ae6a },
      { from: 2.6, to: null, color: 0xcaa05d },
      { from: 4.5, to: null, color: 0xba9051 },
    ],
    specks: [0xffffff, 0xf7b8a6, 0xe6cf98, 0xc9a462],
  },
  props: { palm: 4, umbrella: 2, lifeguard: 1, surfboard: 1, rock: 1 },
  dust: 'sand',
  gravity: 12,
  friction: 0.8,
};

export const DESERT_CITY: Theme = {
  id: 'desert-city',
  name: 'Desert city',
  sky: ['#3a9be0', '#8ccff5', '#f1e7cd', '#f6d9a2'],
  sun: { x: 0.72, y: 0.16, core: '#fffbe6', glow: 'rgba(255, 222, 150, 0.6)' },
  cloudCount: 2,
  layers: [
    {
      kind: 'city',
      top: '#bdbace',
      bottom: '#aaa8be',
      heightFrac: 0.52,
      baseFrac: 0.66,
      windows: ['#dfe7f2'],
      windowChance: 0.45,
      roofs: ['spire', 'antenna', 'flat', 'stepped', 'dome'],
      px: 0.035,
      py: 0.02,
      seed: 71,
    },
    { kind: 'hills', top: '#eccb92', bottom: '#dfb77b', heightFrac: 0.15, baseFrac: 0.7, px: 0.09, py: 0.045, seed: 73 },
    { kind: 'hills', top: '#f1d199', bottom: '#e3bc7e', heightFrac: 0.11, baseFrac: 0.74, palms: '#6f8a44', px: 0.2, py: 0.09, seed: 79 },
  ],
  ground: {
    surface: 'sand',
    top: 0xeec27a,
    topLight: 0xfadca1,
    topDark: 0xd6a159,
    layers: [
      { from: 0.3, to: null, color: 0xe0b06a },
      { from: 1.3, to: 1.6, color: 0xd09f5b },
      { from: 2.8, to: null, color: 0xc39052 },
      { from: 4.6, to: null, color: 0xb18047 },
    ],
    specks: [0xc98e4c, 0xf3d29a, 0xa87640],
  },
  props: { datepalm: 4, lamp: 2, sandhouse: 2, rock: 1 },
  dust: 'sand',
  gravity: 12,
  friction: 0.78,
};

export const JUNGLE: Theme = {
  id: 'jungle',
  name: 'Rainforest',
  sky: ['#5aa995', '#9bd2b4', '#e1f1d0', '#f3efc8'],
  sun: { x: 0.8, y: 0.2, core: '#fffbe6', glow: 'rgba(255, 245, 190, 0.5)' },
  cloudCount: 4,
  layers: [
    { kind: 'hills', top: '#93c29d', bottom: '#7aae88', heightFrac: 0.36, baseFrac: 0.64, px: 0.035, py: 0.02, seed: 81 },
    { kind: 'canopy', top: '#4f8f4f', bottom: '#3c7741', heightFrac: 0.3, baseFrac: 0.7, px: 0.09, py: 0.045, seed: 83 },
    { kind: 'canopy', top: '#2f6f3a', bottom: '#245b30', heightFrac: 0.22, baseFrac: 0.75, px: 0.2, py: 0.09, seed: 89 },
  ],
  ground: {
    surface: 'grass',
    top: 0x3f9040,
    topLight: 0x76c455,
    topDark: 0x2a6a2c,
    layers: [
      { from: 0.26, to: null, color: 0x5c3c22 },
      { from: 1.3, to: 1.65, color: 0x4d321d },
      { from: 2.5, to: null, color: 0x4d321d },
      { from: 3.5, to: 3.9, color: 0x3f2817 },
      { from: 5.0, to: null, color: 0x3f2817 },
    ],
    specks: [0x6e4c2d, 0x3a2414, 0x7d5a35],
    flowers: [0xff5a7a, 0xffd166, 0xff8c42],
  },
  props: { jtree: 4, fern: 3, palm: 2, mossrock: 1 },
  dust: 'mud',
  gravity: 12,
  friction: 0.62,
};

export const SKY: Theme = {
  id: 'sky',
  name: 'Sky islands',
  sky: ['#36287a', '#8659b6', '#f19bb6', '#ffd6a4'],
  sun: { x: 0.5, y: 0.5, core: '#fff3d8', glow: 'rgba(255, 190, 150, 0.6)', size: 0.9 },
  cloudCount: 6,
  cloudColors: ['#fff1f6', '#f2b6cf'],
  layers: [
    { kind: 'islands', top: '#7b60a3', bottom: '#5c4685', accent: '#a7cf7c', heightFrac: 0.46, baseFrac: 0.56, px: 0.03, py: 0.02, seed: 91 },
    { kind: 'cloudsea', top: '#ffe2ed', bottom: '#f6c4d8', heightFrac: 0.22, baseFrac: 0.72, px: 0.06, py: 0.03, seed: 93 },
    { kind: 'cloudsea', top: '#fff5f9', bottom: '#fad8e6', heightFrac: 0.15, baseFrac: 0.8, px: 0.15, py: 0.07, seed: 97 },
  ],
  ground: {
    surface: 'cloud',
    top: 0xffffff,
    topLight: 0xffffff,
    topDark: 0xead9f2,
    layers: [
      { from: 0.32, to: null, color: 0xf4e8f8 },
      { from: 1.2, to: 1.5, color: 0xe9d8f3 },
      { from: 2.4, to: null, color: 0xdcc7ed },
      { from: 4.0, to: null, color: 0xcdb5e4 },
    ],
    specks: [0xffffff, 0xf7e2ff],
  },
  props: { puff: 4, island: 2, balloon: 1, crystal: 2 },
  dust: 'cloudpuff',
  gravity: 7,
  friction: 0.9,
};

// ---------------------------------------------------------------- Iran

/** Tehran on a sunny day: the Alborz behind the city, the Azadi Tower and the Milad Tower. */
export const TEHRAN: Theme = {
  id: 'tehran',
  name: 'Tehran',
  sky: ['#2a88db', '#6cb8f1', '#cfe7f6', '#f3e9d4'],
  sun: { x: 0.84, y: 0.17, core: '#fffdf0', glow: 'rgba(255, 236, 170, 0.6)' },
  cloudCount: 2,
  layers: [
    { kind: 'mountains', top: '#cfd9e6', bottom: '#aebdd0', heightFrac: 0.4, baseFrac: 0.6, snow: true, px: 0.02, py: 0.01, seed: 1411 },
    { kind: 'landmark', landmark: 'milad', top: '#b9c2cf', bottom: '#a7b0bd', heightFrac: 0.5, baseFrac: 0.66, at: 0.16, px: 0.028, py: 0.015, seed: 1412 },
    {
      kind: 'city',
      top: '#c9c2b6',
      bottom: '#b9b1a4',
      heightFrac: 0.24,
      baseFrac: 0.67,
      windows: ['#e3ecf5', '#9fb6cc'],
      windowChance: 0.3,
      roofs: ['flat', 'antenna', 'flat', 'stepped'],
      px: 0.033,
      py: 0.018,
      seed: 1413,
    },
    { kind: 'landmark', landmark: 'azadi', top: '#f2ece0', bottom: '#d8cfbd', heightFrac: 0.44, baseFrac: 0.72, at: 0.6, px: 0.045, py: 0.024, seed: 1414 },
    { kind: 'hills', top: '#93c271', bottom: '#73a659', trees: '#4f8a45', heightFrac: 0.1, baseFrac: 0.76, px: 0.2, py: 0.09, seed: 1415 },
  ],
  ground: {
    surface: 'asphalt',
    top: 0x484b53,
    topLight: 0x9ea4ae,
    topDark: 0x2d2f35,
    line: 0xf6f1e2,
    layers: [
      { from: 0.36, to: null, color: 0x9a8670 },
      { from: 1.1, to: 1.35, color: 0x8a765f },
      { from: 2.3, to: null, color: 0x7c6a55 },
      { from: 4.2, to: null, color: 0x6c5b48 },
    ],
    specks: [0xb39f86, 0x6e5d4a],
  },
  props: { lamp: 3, chenar: 2, tbuilding: 1, bush: 2, cone: 1 },
  dust: 'smoke',
  gravity: 12,
  friction: 1.02,
};

/** Rasht: green and wet. The weather changes as you drive: light rain, downpours, clouds and sunny spells. */
export const RASHT: Theme = {
  id: 'rasht',
  name: 'Rasht',
  sky: ['#5f88b4', '#97bbd8', '#d5e4ee', '#eef1ea'],
  sun: { x: 0.76, y: 0.17, core: '#fffdf0', glow: 'rgba(255, 240, 190, 0.5)' },
  cloudCount: 9,
  cloudColors: ['#f3f6f9', '#b6c3d1'],
  layers: [
    { kind: 'mountains', top: '#86a89a', bottom: '#6e9184', heightFrac: 0.34, baseFrac: 0.62, px: 0.02, py: 0.01, seed: 1421 },
    { kind: 'hills', top: '#6f9e74', bottom: '#5b8b62', trees: '#4a7d52', heightFrac: 0.2, baseFrac: 0.67, px: 0.03, py: 0.016, seed: 1422 },
    { kind: 'landmark', landmark: 'rasht-hall', top: '#f6f2ea', bottom: '#ddd5c6', heightFrac: 0.42, baseFrac: 0.7, at: 0.6, px: 0.045, py: 0.024, seed: 1423 },
    { kind: 'village', top: '#f3eee4', bottom: '#5f9a58', accent: '#c4633a', heightFrac: 0.13, baseFrac: 0.76, px: 0.09, py: 0.045, seed: 1424 },
    { kind: 'hills', top: '#5ea457', bottom: '#4a8e47', trees: '#3a7638', heightFrac: 0.09, baseFrac: 0.79, px: 0.2, py: 0.09, seed: 1425 },
  ],
  ground: {
    surface: 'asphalt',
    top: 0x3d424a,
    topLight: 0x8d97a5,
    topDark: 0x24282e,
    line: 0xf1ede0,
    layers: [
      { from: 0.36, to: null, color: 0x6b5a45 },
      { from: 1.1, to: 1.35, color: 0x5c4c39 },
      { from: 2.3, to: null, color: 0x524331 },
      { from: 4.2, to: null, color: 0x463829 },
    ],
    specks: [0x7d6a52, 0x3f3226],
  },
  props: { lamp: 3, gilanhouse: 2, tree: 3, tree2: 2, bush: 2 },
  dust: 'smoke',
  gravity: 12,
  friction: 1.0,
  weather: { odds: { sunny: 2, cloudy: 3, rain: 5, storm: 2 }, start: 'rain', wetGrip: 0.24 },
};

/** Isfahan in the sun: the Si-o-se-pol over the river, domes and minarets behind it. The road crosses old stone bridges. */
export const ISFAHAN: Theme = {
  id: 'isfahan',
  name: 'Isfahan',
  sky: ['#2d8cdb', '#78c1f3', '#d7eefb', '#f8ebd0'],
  sun: { x: 0.2, y: 0.18, core: '#fffdf0', glow: 'rgba(255, 233, 160, 0.6)' },
  cloudCount: 2,
  layers: [
    { kind: 'mountains', top: '#cdb19b', bottom: '#b59985', heightFrac: 0.3, baseFrac: 0.6, px: 0.02, py: 0.01, seed: 1431 },
    { kind: 'landmark', landmark: 'naqsh', top: '#d8c3a0', bottom: '#c4ad88', heightFrac: 0.42, baseFrac: 0.66, at: 0.22, px: 0.03, py: 0.016, seed: 1432 },
    { kind: 'landmark', landmark: 'sio-se-pol', top: '#d9a868', bottom: '#b9874a', accent: '#5aa7c9', heightFrac: 0.24, baseFrac: 0.75, at: 0.64, px: 0.05, py: 0.026, seed: 1433 },
    { kind: 'hills', top: '#9cc77a', bottom: '#7eab60', trees: '#5c8f48', heightFrac: 0.08, baseFrac: 0.79, px: 0.2, py: 0.09, seed: 1434 },
  ],
  ground: {
    surface: 'grass',
    top: 0x7dbb4a,
    topLight: 0xb8e27a,
    topDark: 0x528c36,
    layers: [
      { from: 0.26, to: null, color: 0xb0845a },
      { from: 1.35, to: 1.7, color: 0x9c7149 },
      { from: 2.6, to: null, color: 0x9c7149 },
      { from: 3.55, to: 3.95, color: 0x83603d },
      { from: 5.1, to: null, color: 0x83603d },
    ],
    specks: [0xc99a6c, 0x8a6440, 0xd9b48a],
    flowers: [0xffffff, 0xffd84a, 0xff8fab],
  },
  props: { chenar: 3, cypress: 2, lamp: 1, bush: 2, rock: 1 },
  dust: 'dust',
  gravity: 12,
  friction: 0.95,
};

/** Shiraz: gardens and flowers everywhere, cypresses and orange trees, and Persepolis on its terrace. */
export const SHIRAZ: Theme = {
  id: 'shiraz',
  name: 'Shiraz',
  sky: ['#3091de', '#7cc4f4', '#d8eefa', '#fbecda'],
  sun: { x: 0.8, y: 0.2, core: '#fffdf0', glow: 'rgba(255, 230, 170, 0.6)' },
  cloudCount: 3,
  layers: [
    { kind: 'mountains', top: '#c4a58c', bottom: '#ab8d76', heightFrac: 0.34, baseFrac: 0.6, px: 0.02, py: 0.01, seed: 1441 },
    { kind: 'landmark', landmark: 'persepolis', top: '#d8c6a6', bottom: '#bfa886', heightFrac: 0.44, baseFrac: 0.72, at: 0.58, px: 0.035, py: 0.02, seed: 1442 },
    { kind: 'hills', top: '#86c26a', bottom: '#6aa956', cypress: '#2f6b3a', heightFrac: 0.09, baseFrac: 0.77, px: 0.09, py: 0.045, seed: 1443 },
    { kind: 'hills', top: '#74bf5b', bottom: '#5aa648', trees: '#3d8a3e', heightFrac: 0.09, baseFrac: 0.79, px: 0.2, py: 0.09, seed: 1444 },
  ],
  ground: {
    surface: 'grass',
    top: 0x5fb447,
    topLight: 0x9fe06a,
    topDark: 0x3a8a33,
    layers: [
      { from: 0.26, to: null, color: 0x9c6a3d },
      { from: 1.35, to: 1.7, color: 0x86582f },
      { from: 2.6, to: null, color: 0x86582f },
      { from: 3.55, to: 3.95, color: 0x6d4625 },
      { from: 5.1, to: null, color: 0x6d4625 },
    ],
    specks: [0xb47d48, 0x7a4c24, 0xc69060],
    flowers: [0xe8325a, 0xff8fb1, 0xffffff, 0xffd23f, 0xa77bff, 0xff6b3d],
    flowerCount: 16,
  },
  props: { cypress: 4, orangetree: 3, rosebush: 3, flowerbed: 2, tree: 1 },
  propGap: [2, 7],
  dust: 'dust',
  gravity: 12,
  friction: 0.92,
};

/**
 * Deylaman, high in the hills of Gilan: green slopes above a sea of clouds, and the road keeps climbing into the snow.
 * It sets off in the sun; higher up a light snow sets in for a long while, then a heavy fall, and past it the sky
 * clears over a white world.
 */
export const DEYLAMAN: Theme = {
  id: 'deylaman',
  name: 'Deylaman',
  sky: ['#4b97d5', '#8fc6ec', '#dcf0f8', '#f1f4ec'],
  sun: { x: 0.7, y: 0.2, core: '#fffdf0', glow: 'rgba(255, 240, 190, 0.55)' },
  cloudCount: 5,
  layers: [
    { kind: 'mountains', top: '#a3bdb5', bottom: '#8aa89e', heightFrac: 0.44, baseFrac: 0.58, px: 0.02, py: 0.01, seed: 1451 },
    { kind: 'cloudsea', top: '#ffffff', bottom: '#e6eef3', heightFrac: 0.14, baseFrac: 0.64, px: 0.03, py: 0.015, seed: 1452 },
    { kind: 'hills', top: '#7cbf6e', bottom: '#62a85a', trees: '#3f7f45', houses: '#c4633a', heightFrac: 0.26, baseFrac: 0.73, px: 0.07, py: 0.035, seed: 1453 },
    { kind: 'hills', top: '#56a24f', bottom: '#448c42', trees: '#2f6f35', heightFrac: 0.13, baseFrac: 0.8, px: 0.2, py: 0.09, seed: 1454 },
  ],
  ground: {
    surface: 'grass',
    top: 0x58ab46,
    topLight: 0x98d96c,
    topDark: 0x357f31,
    layers: [
      { from: 0.26, to: null, color: 0x86603c },
      { from: 1.35, to: 1.7, color: 0x725031 },
      { from: 2.6, to: null, color: 0x725031 },
      { from: 3.55, to: 3.95, color: 0x5c3f25 },
      { from: 5.1, to: null, color: 0x5c3f25 },
    ],
    specks: [0x9a7550, 0x5f4128, 0x8a8a8a],
    flowers: [0xffffff, 0xffe066, 0xb5a7ff, 0xff8fab],
    flowerCount: 7,
  },
  props: { pine: 3, tree: 2, bush: 3, gilanhouse: 1, rock: 2 },
  dust: 'dust',
  gravity: 12,
  friction: 0.95,
  snow: {
    fall: [
      [0, 0, 0],
      [280, 0, 0.12],
      [420, 0.2, 0.55], // the first flakes
      [700, 0.3, 0.6],
      [900, 0.16, 0.5], // a light snow for a long while
      [1150, 0.32, 0.62],
      [1320, 1, 1], // heavy snow
      [1700, 1, 1],
      [1850, 0.12, 0.45],
      [1960, 0, 0.12], // it stops, and the sky clears
      [2150, 0, 0],
    ],
    cover: [
      [400, 0],
      [650, 0.3],
      [1100, 0.6],
      [1450, 1],
    ],
    grip: 0.15,
  },
};

/**
 * Arghavan: spring, when the Judas trees (arghavan) bloom purple. Flowers on the slopes all the way to the
 * mountains, fallen blossom on the road, and purple trees on both sides of it.
 */
export const ARGHAVAN: Theme = {
  id: 'arghavan',
  name: 'Arghavan',
  sky: ['#4a8fd8', '#8cc3f0', '#e2eefa', '#fbeef6'],
  sun: { x: 0.78, y: 0.18, core: '#fffdf0', glow: 'rgba(255, 232, 210, 0.55)' },
  cloudCount: 4,
  layers: [
    { kind: 'mountains', top: '#bcb5da', bottom: '#a29cc6', heightFrac: 0.36, baseFrac: 0.6, snow: true, px: 0.02, py: 0.01, seed: 1461 },
    {
      kind: 'hills',
      top: '#afd384',
      bottom: '#97c26f',
      trees: '#a34a93',
      flowers: ['#c45aa8', '#e08cc6', '#ffffff', '#f4d35e'],
      heightFrac: 0.2,
      baseFrac: 0.67,
      px: 0.04,
      py: 0.02,
      seed: 1462,
    },
    {
      kind: 'hills',
      top: '#97c76d',
      bottom: '#7cb158',
      trees: '#93408a',
      flowers: ['#b1449b', '#d873b8', '#ffffff', '#f7c948', '#9c6ad6'],
      heightFrac: 0.15,
      baseFrac: 0.74,
      px: 0.09,
      py: 0.045,
      seed: 1463,
    },
    {
      kind: 'hills',
      top: '#82bd5b',
      bottom: '#66a448',
      trees: '#9a3f8c',
      flowers: ['#c24fa6', '#e58ccb', '#ffffff', '#f6d04d', '#9b5fe0'],
      heightFrac: 0.1,
      baseFrac: 0.8,
      px: 0.2,
      py: 0.09,
      seed: 1464,
    },
  ],
  ground: {
    surface: 'grass',
    top: 0x66b947,
    topLight: 0xa6e07a,
    topDark: 0x418b35,
    layers: [
      { from: 0.26, to: null, color: 0x9b6a3f },
      { from: 1.35, to: 1.7, color: 0x855733 },
      { from: 2.6, to: null, color: 0x855733 },
      { from: 3.55, to: 3.95, color: 0x6b4527 },
      { from: 5.1, to: null, color: 0x6b4527 },
    ],
    specks: [0xb47d48, 0x7a4c24, 0xc69060],
    flowers: [0xc24fa6, 0xe58ccb, 0xffffff, 0xf6d04d, 0x9b5fe0, 0xff86c4],
    flowerCount: 44,
    petals: [0xc75aa9, 0xd979bb, 0xb2449a, 0xeaa2d6],
  },
  props: { arghavan: 5, arghavan2: 3, bloombush: 3, flowerbed: 2, rosebush: 1 },
  propGap: [2, 6],
  front: { props: { arghavan: 3, arghavan2: 2 }, every: 12, gap: 5, chance: 0.92, scale: [1.15, 1.4], drop: 0.9 },
  dust: 'dust',
  gravity: 12,
  friction: 0.93,
};
