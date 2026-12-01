import { Noise1D, mulberry32 } from './rng';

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
  /** Meters until hills reach full size. */
  rampLength: number;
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
}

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

export type PickupKind = 'fuel' | 'repair';

export interface PickupSpot {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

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

  constructor(readonly spec: TrackSpec) {
    const s = spec.seed;
    this.big = new Noise1D(s * 31 + 1);
    this.mid = new Noise1D(s * 31 + 2);
    this.small = new Noise1D(s * 31 + 3);
    this.long = new Noise1D(s * 31 + 4);
    this.long0 = this.long.get(spec.flatStart / 260);
    if (spec.bridges) this.placeBridges();
    this.layout();
  }

  /** The hills alone, without bridges (meters, up). */
  natural(x: number): number {
    const { flatStart, rampLength, hillHeight: H, bumpiness: B } = this.spec;
    if (x <= flatStart) return 0;
    const wl = this.spec.wavelength ?? 1;
    const fade = smooth((x - flatStart) / 45);
    const d = smooth((x - flatStart) / rampLength);
    const big = this.big.get(x / (34 * wl)) * lerp(3.4, 7.5, d) * H;
    const mid = this.mid.get(x / (12 * wl)) * lerp(0.9, 2.2, d) * H;
    const small = this.small.get(x / 4.1) * lerp(0.06, 0.3, d) * B;
    const long = (this.long.get(x / 260) - this.long0) * 22 * H;
    const climb = (this.spec.climb ?? 0) * Math.max(0, x - flatStart - 20) * smooth((x - flatStart) / 120);
    return fade * (big + mid + small + long) + climb;
  }

  /** Ground height in meters at world x (positive = up): the hills, or a bridge deck. This is what you drive on. */
  height(x: number): number {
    const b = this.bridgeAt(x);
    return b ? deck(b, x) : this.natural(x);
  }

  /** The ground as drawn: under a bridge, the valley with a river channel cut into it (meters, up). */
  bed(x: number): number {
    const b = this.bridgeAt(x);
    if (!b) return this.natural(x);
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
    const rand = mulberry32(seed ^ 0x5bd1e995);

    // Coins come in groups: straight lines that follow the ground, or arcs.
    let id = 0;
    let group = 0;
    let x = 36;
    while (x < length) {
      const n = 5 + Math.floor(rand() * 6);
      const gap = 1.15;
      const arc = rand() < 0.35;
      for (let i = 0; i < n; i++) {
        const cx = x + i * gap;
        const lift = 1.05 + (arc ? Math.sin((i / (n - 1)) * Math.PI) * 1.3 : 0);
        const big = group % 4 === 3 && i === Math.floor(n / 2);
        this.coins.push({ id: id++, x: cx, y: -(this.height(cx) + lift), value: big ? 25 : 5 });
      }
      group++;
      x += n * gap + 30 + rand() * 50;
    }

    // Fuel cans get further apart the further you drive.
    let pid = 0;
    const fuelXs: number[] = [];
    let fx = 165;
    for (let k = 0; fx < length; k++) {
      fuelXs.push(fx);
      this.pickups.push({ id: pid++, kind: 'fuel', x: fx, y: -(this.height(fx) + 0.62) });
      fx += Math.min(230 + 32 * k, 640);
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
