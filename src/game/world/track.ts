import { hashSeed, Noise1D, mulberry32 } from './rng';

/**
 * A track is fully described by a seed plus a few numbers, so a level can be
 * saved as a tiny JSON object and every player gets exactly the same hills.
 */
export interface TrackSpec {
  seed: number;
  /** 1 = normal hill size. */
  hillHeight: number;
  /** 1 = normal small bumps. */
  bumpiness: number;
  /** Meters of flat road at the start. */
  flatStart: number;
  /** Meters of track that get coins and fuel laid out. */
  length: number;
  /** Stretches the hills: above 1 = longer, gentler waves; below 1 = short, steep ones. */
  wavelength?: number;
  /** A steady climb on top of the hills: meters gained per meter driven (e.g. 0.07 = 70 m per km). */
  climb?: number;
  /** Old stone bridges over river valleys every few hundred meters. */
  bridges?: boolean;
  /** Patches of mud on the road, about one every hundred meters or so: the tyres slip on them. */
  dirt?: boolean;
  /** A speed bump every this many meters, just past the distance sign. */
  speedBumps?: number;
  /** How grippy the road is (1 = like the theme's friction at 1). Climbs never get steeper than tyres can hold on it. */
  grip?: number;
}

/** Speed bumps: half their length and their height (meters), and how far past the distance sign they sit. */
export const BUMP_HALF = 1.0;
export const BUMP_HEIGHT = 0.17;
const BUMP_AFTER = 4;

/** A patch of mud on the road, from x0 to x1 (meters). */
export interface DirtPatch {
  x0: number;
  x1: number;
}

/** Each stretch of this many meters has at most one mud patch. */
const DIRT_EVERY = 130;

/** A stone bridge: a deck from bank to bank over a river valley, held up by arches. */
export interface Bridge {
  x0: number;
  x1: number;
  /** Deck height at each bank (meters, up). */
  h0: number;
  h1: number;
  /** How deep the river channel is cut into the valley floor. */
  depth: number;
  /** Height of the river's surface. */
  water: number;
  /** Distance between piers. */
  span: number;
}

export interface CoinSpot {
  id: number;
  x: number; // meters
  y: number; // meters, y-down (physics space)
  value: number;
}

/** Where a coin lies along the road (meters), how high above the road, and what it's worth. */
export interface CoinPlace {
  x: number;
  lift: number;
  value: number;
}

/**
 * The coins on a track with this seed, up to `length` meters: groups in straight lines that follow the ground,
 * or arcs, with a 25-coin gem in the middle of every fourth group. They need nothing but the seed, so the
 * server counts them too, to know how many coins a run can have picked up (coinCap in net/wallet.ts).
 */
export function coinPlaces(seed: number, length: number): CoinPlace[] {
  const rand = mulberry32(seed ^ 0x5bd1e995);
  const out: CoinPlace[] = [];
  let group = 0;
  let x = 36;
  while (x < length) {
    const n = 5 + Math.floor(rand() * 6);
    const gap = 1.15;
    const arc = rand() < 0.35;
    for (let i = 0; i < n; i++) {
      const big = group % 4 === 3 && i === Math.floor(n / 2);
      out.push({ x: x + i * gap, lift: 1.05 + (arc ? Math.sin((i / (n - 1)) * Math.PI) * 1.3 : 0), value: big ? 25 : 5 });
    }
    group++;
    x += n * gap + 30 + rand() * 50;
  }
  return out;
}

export type PickupKind = 'fuel' | 'repair';

export interface PickupSpot {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/**
 * How hard the road is (meters from the start -> 0..2.3), the same on every level: a short easy start, then medium,
 * hard, harder and on to extreme. It rises between these points and levels off at each, so every stage gets a
 * stretch of its own.
 */
export const STAGES: { from: number; d: number; name: string }[] = [
  { from: 0, d: 0, name: 'Easy' },
  { from: 200, d: 0.45, name: 'Medium' },
  { from: 600, d: 1.0, name: 'Hard' },
  { from: 1300, d: 1.5, name: 'Harder' },
  { from: 2400, d: 1.9, name: 'Hardest' },
  { from: 4500, d: 2.3, name: 'Extreme' },
];

export function difficultyAt(s: number): number {
  if (s <= 0) return 0;
  for (let i = 1; i < STAGES.length; i++) {
    const b = STAGES[i];
    if (s < b.from) {
      const a = STAGES[i - 1];
      return lerp(a.d, b.d, smooth((s - a.from) / (b.from - a.from)));
    }
  }
  return STAGES[STAGES.length - 1].d;
}

/** Spacing of the road's height table (meters). The physics ground has its vertices on the same grid. */
const GRID = 0.5;

/**
 * Dips are rounded off to at least this radius (m), the way a ball this big rolled over the road would leave them.
 * In a sharp dip a car's nose dug into the far side and it stopped dead at the bottom, where it couldn't climb out;
 * now it drives through and on up. Crests keep their shape (and their jumps).
 */
export const DIP_RADIUS = 8;
/** How many table entries the ball reaches either side of its middle, and the height of its lower edge there. */
const REACH = Math.round(DIP_RADIUS / GRID);
const ARC = Array.from({ length: REACH + 1 }, (_, k) => Math.sqrt(DIP_RADIUS ** 2 - (k * GRID) ** 2));

/** The array, or a longer copy of it if it has no entry `n`. */
function room(a: Float32Array<ArrayBuffer>, n: number): Float32Array<ArrayBuffer> {
  if (n < a.length) return a;
  const bigger = new Float32Array(Math.max(n + 1, a.length * 2));
  bigger.set(a);
  return bigger;
}

/**
 * The steepest the road gets (rise over run) at a difficulty `d` (see STAGES) on a road with this much grip. Tyres
 * hold on a slope up to the square root of their own grip times the road's. The limit starts well below what the
 * starter car's tyres can climb and ends a little above it, where upgraded tyres still hold: hard, never impossible.
 */
export function maxSlope(d: number, grip: number): number {
  return Math.sqrt(1.05 * grip) * lerp(0.75, 1.1, smooth(d / 2));
}

/** A bridge deck: straight from bank to bank, with a gentle hump in the middle. */
export function deck(b: Bridge, x: number): number {
  const t = (x - b.x0) / (b.x1 - b.x0);
  return lerp(b.h0, b.h1, t) + 0.35 * Math.sin(Math.PI * t);
}

export class Track {
  readonly coins: CoinSpot[] = [];
  /** Fuel cans and repair toolboxes, sorted by x. */
  readonly pickups: PickupSpot[] = [];
  /** Bridges, sorted by x (only on tracks with bridges). */
  readonly bridges: Bridge[] = [];

  private readonly big: Noise1D;
  private readonly mid: Noise1D;
  private readonly small: Noise1D;
  private readonly long: Noise1D;
  private readonly long0: number;
  /** Height gained by the steady climb after each whole meter from the start (levels that climb). */
  private readonly climbed: Float32Array | null = null;
  private readonly dirtCache = new Map<number, DirtPatch | null>();
  /** The road's height every GRID meters from x = 0, filled in as far as anyone has asked (see natural()). */
  private heights = new Float32Array(1024);
  private filled = 1; // entries so far (the first is 0)
  /** The hills with their slopes eased, before the dips are rounded off (entries as in `heights`). */
  private eased = new Float32Array(1024);
  private easedFilled = 1;
  /** The last of those at full precision, and the hills' height there before their slope was limited. */
  private last = 0;
  private lastHills = 0;
  /** How high the middle of a ball of DIP_RADIUS resting on the eased hills is, over each entry. */
  private ball = new Float32Array(1024);
  private ballFilled = 0;

  constructor(readonly spec: TrackSpec) {
    const s = spec.seed;
    this.big = new Noise1D(s * 31 + 1);
    this.mid = new Noise1D(s * 31 + 2);
    this.small = new Noise1D(s * 31 + 3);
    this.long = new Noise1D(s * 31 + 4);
    this.long0 = this.long.get(spec.flatStart / 260);
    if (spec.climb) {
      // The climb starts gently too: a third of its steepness at first, all of it from 1.5 km on.
      const n = Math.ceil(spec.length + 500);
      const t = new Float32Array(n + 1);
      for (let i = 1; i <= n; i++) {
        const u = i - 0.5;
        t[i] = t[i - 1] + (u < 20 ? 0 : spec.climb * lerp(0.3, 1, smooth((u - 20) / 1500)));
      }
      this.climbed = t;
    }
    if (spec.bridges) this.placeBridges();
    this.layout();
  }

  /** The hills alone, without bridges (meters, up): a smooth curve through the height table. */
  natural(x: number): number {
    if (x <= this.spec.flatStart) return 0;
    const u = x / GRID;
    const i = Math.floor(u);
    if (i + 2 >= this.filled) this.fill(i + 2);
    const h = this.heights;
    const t = u - i;
    const p0 = h[Math.max(0, i - 1)];
    const p1 = h[i];
    const p2 = h[i + 1];
    const p3 = h[i + 2];
    return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
  }

  /** Fills the height table up to entry `n`: the eased hills (see ease()), with their dips rounded off. */
  private fill(n: number): void {
    this.ease(n + 2 * REACH);
    this.ball = room(this.ball, n + REACH);
    for (let j = this.ballFilled; j <= n + REACH; j++) this.ball[j] = this.ballOver(j);
    this.ballFilled = Math.max(this.ballFilled, n + REACH + 1);
    this.heights = room(this.heights, n);
    for (let i = this.filled; i <= n; i++) {
      // The lowest the ball's lower edge gets over this spot as it rolls past.
      let low = Infinity;
      for (let k = -REACH; k <= REACH; k++) {
        const j = i + k;
        low = Math.min(low, (j < 0 ? this.ballOver(j) : this.ball[j]) - ARC[Math.abs(k)]);
      }
      this.heights[i] = low;
    }
    this.filled = n + 1;
  }

  /** Where the middle of the ball is when it rests on the eased hills over entry j. */
  private ballOver(j: number): number {
    let top = -Infinity;
    for (let k = -REACH; k <= REACH; k++) top = Math.max(top, (j + k <= 0 ? 0 : this.eased[j + k]) + ARC[Math.abs(k)]);
    return top;
  }

  /** Fills the eased hills up to entry `n`: the hills, with slopes steeper than tyres can hold eased to what they can. */
  private ease(n: number): void {
    this.eased = room(this.eased, n);
    for (let i = this.easedFilled; i <= n; i++) {
      const x = i * GRID;
      const hills = this.hills(x);
      const slope = (hills - this.lastHills) / GRID;
      const r = (slope / maxSlope(difficultyAt(x - this.spec.flatStart), this.spec.grip ?? 0.9)) ** 2;
      // Gentle slopes stay as they are; steep ones level off at the limit.
      this.last += (GRID * slope) / Math.sqrt(Math.sqrt(1 + r * r));
      this.lastHills = hills;
      this.eased[i] = this.last;
    }
    this.easedFilled = Math.max(this.easedFilled, n + 1);
  }

  /** The hills as the noise makes them (meters, up). They grow with the distance driven (see STAGES). */
  private hills(x: number): number {
    const { flatStart, hillHeight: H, bumpiness: B } = this.spec;
    if (x <= flatStart) return 0;
    const s = x - flatStart;
    const wl = this.spec.wavelength ?? 1;
    const fade = smooth(s / 45);
    const d = difficultyAt(s);
    // A level's own steepness (tall or short waves make it steeper) sets its character in the middle stages. Steep
    // levels start as gently as the others, and in the later stages gentle and steep levels end up nearly as hard.
    const steep = H / wl;
    const start = lerp(Math.min(1, steep), steep, smooth(d / 0.85));
    const calm = lerp(start, 1, 0.8 * smooth((d - 0.1) / 1.2)) / steep;
    const big = this.big.get(x / (34 * wl)) * (2.4 + 5.6 * d) * H * calm;
    const mid = this.mid.get(x / (12 * wl)) * (0.6 + 1.7 * d) * H * calm;
    const small = this.small.get(x / 4.1) * (0.04 + 0.28 * d) * B;
    const long = (this.long.get(x / 260) - this.long0) * (13 + 10 * d) * H * calm;
    return fade * (big + mid + small + long) + this.climbAt(s);
  }

  /** Height gained by the steady climb, s meters from the start. */
  private climbAt(s: number): number {
    const t = this.climbed;
    if (!t) return 0;
    const n = t.length - 1;
    if (s >= n) return t[n] + (s - n) * (this.spec.climb ?? 0);
    const i = Math.floor(s);
    return t[i] + (t[i + 1] - t[i]) * (s - i);
  }

  /** Ground height in meters at world x (positive = up): the hills (with any speed bump), or a bridge deck. This is what you drive on. */
  height(x: number): number {
    const b = this.bridgeAt(x);
    return b ? deck(b, x) : this.natural(x) + this.bump(x);
  }

  /** How much a speed bump raises the road at x (meters), 0 away from them. */
  bump(x: number): number {
    const every = this.spec.speedBumps;
    if (!every) return 0;
    const c = this.bumpCentre(Math.round((x - BUMP_AFTER) / every));
    if (c === null) return 0;
    const d = Math.abs(x - c) / BUMP_HALF;
    return d >= 1 ? 0 : BUMP_HEIGHT * Math.cos((d * Math.PI) / 2) ** 2;
  }

  /** The middle of the k-th speed bump (just past the k-th distance sign it's spaced by), or null if there is none. */
  private bumpCentre(k: number): number | null {
    const every = this.spec.speedBumps;
    if (!every || k < 1) return null;
    const c = k * every + BUMP_AFTER;
    return this.bridgeAt(c) ? null : c;
  }

  /** Middles of the speed bumps that reach into [x0, x1]. */
  bumpsIn(x0: number, x1: number): number[] {
    const every = this.spec.speedBumps;
    if (!every) return [];
    const out: number[] = [];
    for (let k = Math.ceil((x0 - BUMP_AFTER - BUMP_HALF) / every); k * every + BUMP_AFTER - BUMP_HALF <= x1; k++) {
      const c = this.bumpCentre(k);
      if (c !== null) out.push(c);
    }
    return out;
  }

  /**
   * Where the physics ground gets its vertices in [x0, x1]: every `step` meters, and four times closer over speed
   * bumps so they come out round. All on one fixed grid, so neighbouring chunks agree at their seams.
   */
  groundXs(x0: number, x1: number, step: number): number[] {
    const fine = step / 4;
    const bumps = this.bumpsIn(x0 - step, x1 + step);
    const out: number[] = [];
    for (let i = Math.ceil(x0 / fine - 1e-9); i * fine <= x1 + 1e-9; i++) {
      const x = i * fine;
      if (i % 4 === 0 || bumps.some((c) => Math.abs(x - c) <= BUMP_HALF + fine)) out.push(x);
    }
    return out;
  }

  /** The mud patch in the stretch [i, i + 1) x DIRT_EVERY, if there is one. */
  private dirtPatch(i: number): DirtPatch | null {
    if (!this.spec.dirt || i < 1) return null;
    const cached = this.dirtCache.get(i);
    if (cached !== undefined) return cached;
    const rand = mulberry32(hashSeed(this.spec.seed ^ 0x6d0d, i));
    let patch: DirtPatch | null = null;
    if (rand() < 0.75) {
      const x0 = i * DIRT_EVERY + 8 + rand() * (DIRT_EVERY - 36);
      const x1 = x0 + 4 + rand() * 9;
      // Never on a speed bump or a bridge, and not on the first stretch of road.
      if (x0 > this.spec.flatStart + 40 && this.bumpsIn(x0 - 10, x1 + 10).length === 0 && this.bridgesIn(x0 - 5, x1 + 5).length === 0) {
        patch = { x0, x1 };
      }
    }
    this.dirtCache.set(i, patch);
    return patch;
  }

  /** Mud patches that overlap [x0, x1]. */
  dirtIn(x0: number, x1: number): DirtPatch[] {
    const out: DirtPatch[] = [];
    for (let i = Math.floor(x0 / DIRT_EVERY); i <= Math.floor(x1 / DIRT_EVERY); i++) {
      const p = this.dirtPatch(i);
      if (p && p.x1 >= x0 && p.x0 <= x1) out.push(p);
    }
    return out;
  }

  /** Whether the road at x is muddy. */
  dirtAt(x: number): boolean {
    const p = this.dirtPatch(Math.floor(x / DIRT_EVERY));
    return p !== null && x >= p.x0 && x <= p.x1;
  }

  /** The ground as drawn: under a bridge, the valley with a river channel cut into it (meters, up). */
  bed(x: number): number {
    const b = this.bridgeAt(x);
    if (!b) return this.natural(x) + this.bump(x);
    const t = (x - b.x0) / (b.x1 - b.x0);
    return Math.min(this.natural(x), deck(b, x) - 0.6 * Math.sin(Math.PI * t)) - b.depth * Math.pow(Math.sin(Math.PI * t), 3);
  }

  /** The drawn ground's y in physics space (y-down meters). */
  bedY(x: number): number {
    return -this.bed(x);
  }

  /** Bridges that overlap [x0, x1]. */
  bridgesIn(x0: number, x1: number): Bridge[] {
    return this.bridges.filter((b) => b.x1 >= x0 && b.x0 <= x1);
  }

  /** The bridge at x, if any. */
  bridgeAt(x: number): Bridge | null {
    const list = this.bridges;
    let lo = 0;
    let hi = list.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const b = list[mid];
      if (x < b.x0) hi = mid - 1;
      else if (x > b.x1) lo = mid + 1;
      else return b;
    }
    return null;
  }

  /** Ground y in physics space (y-down meters). */
  groundY(x: number): number {
    return -this.height(x);
  }

  /** Slope dy/dx of the ground (positive = uphill). */
  slope(x: number): number {
    return (this.height(x + 0.25) - this.height(x - 0.25)) / 0.5;
  }

  /**
   * Bridges cross real valleys: every few hundred meters, find the lowest spot (the river), then walk out to
   * where both banks reach the same height, so the deck runs level from bank to bank.
   */
  private placeBridges(): void {
    const { length, seed, flatStart } = this.spec;
    const rand = mulberry32(seed ^ 0x2c1b3c6d);
    const reach = 34;
    let x = 130;
    while (x < length) {
      let low = x;
      let lowH = Infinity;
      for (let cx = x - 40; cx <= x + 40; cx += 1) {
        const h = this.natural(cx);
        if (h < lowH) {
          lowH = h;
          low = cx;
        }
      }
      let maxL = -Infinity;
      let maxR = -Infinity;
      for (let d = 0; d <= reach; d += 0.5) {
        maxL = Math.max(maxL, this.natural(low - d));
        maxR = Math.max(maxR, this.natural(low + d));
      }
      const bank = Math.min(lowH + 5.5, maxL, maxR);
      let x0 = low;
      let x1 = low;
      while (x0 > low - reach && this.natural(x0) < bank) x0 -= 0.25;
      while (x1 < low + reach && this.natural(x1) < bank) x1 += 0.25;
      const last = this.bridges[this.bridges.length - 1];
      if (bank - lowH >= 2.2 && x1 - x0 >= 12 && x0 > flatStart + 40 && (!last || x0 > last.x1 + 60)) {
        const len = x1 - x0;
        this.bridges.push({
          x0,
          x1,
          h0: this.natural(x0),
          h1: this.natural(x1),
          depth: 1.1,
          water: lowH + 0.45,
          span: len / Math.max(1, Math.round(len / 4.4)),
        });
        x = x1 + 190 + rand() * 150;
      } else {
        x += 50;
      }
    }
  }

  private layout(): void {
    const { length, seed } = this.spec;

    let id = 0;
    for (const c of coinPlaces(seed, length)) this.coins.push({ id: id++, x: c.x, y: -(this.height(c.x) + c.lift), value: c.value });

    // Fuel cans get further apart the further you drive.
    let pid = 0;
    const fuelXs: number[] = [];
    let fx = 165;
    for (let k = 0; fx < length; k++) {
      fuelXs.push(fx);
      this.pickups.push({ id: pid++, kind: 'fuel', x: fx, y: -(this.height(fx) + 0.62) });
      fx += Math.min(235 + 48 * k, 720);
    }

    // Repair toolboxes are rarer, and never right next to a fuel can.
    let rx = 320;
    for (let k = 0; rx < length; k++) {
      let x = rx;
      while (fuelXs.some((f) => Math.abs(f - x) < 45)) x += 50;
      this.pickups.push({ id: pid++, kind: 'repair', x, y: -(this.height(x) + 0.55) });
      rx += Math.min(430 + 55 * k, 950);
    }
    this.pickups.sort((a, b) => a.x - b.x);
  }
}
