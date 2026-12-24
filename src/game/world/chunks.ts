import Phaser from 'phaser';
import { Chain, Vec2, type Body, type World } from 'planck';
import { CHUNK_M, PPM } from '../../config';
import { isFa, num, t } from '../../i18n';
import { PROP_INFO } from '../art/props';
import { IRAN_FIXED_PROPS } from '../art/propsIran';
import { ORIGINS } from '../art/textures';
import type { Theme } from '../art/theme';
import { hashSeed, mulberry32 } from './rng';
import { snowCoverAt } from './snow';
import { BUMP_HALF, deck, type Bridge, type CoinSpot, type DirtPatch, type PickupSpot, type Track } from './track';

// Streams the track in 16 m chunks: each chunk owns its physics ground, its
// drawn hill, and the props and pickups standing on it. Chunks are built just
// before they scroll into view and thrown away once they are far behind.

const PHYS_STEP = 0.5;
const VIS_STEP = 0.25;

export interface WorldLayers {
  props: Phaser.GameObjects.Layer;
  ground: Phaser.GameObjects.Layer;
  items: Phaser.GameObjects.Layer;
  /** In front of the car: the near row of trees. */
  front: Phaser.GameObjects.Layer;
}

export interface LiveCoin {
  spot: CoinSpot;
  img: Phaser.GameObjects.Image;
  base: number;
}

/** A fuel can or a repair toolbox. */
export interface LivePickup {
  spot: PickupSpot;
  img: Phaser.GameObjects.Image;
  halo: Phaser.GameObjects.Image;
}

interface Chunk {
  body: Body;
  objects: Phaser.GameObjects.GameObject[];
  coins: LiveCoin[];
  pickups: LivePickup[];
}

const PICKUP_ART = {
  fuel: { texture: 'fuel', glow: 'glow' },
  repair: { texture: 'repair', glow: 'glow-blue' },
} as const;

/** Index of the first element with x >= value (array sorted by x). */
function lowerBound<T extends { x: number }>(arr: T[], value: number): number {
  let lo = 0;
  let hi = arr.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (arr[mid].x < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Pixel points along a pointed arch from x0 to x1 (springing at y, tip `rise` above it, y-down meters). */
function archPoints(x0: number, x1: number, y: number, rise: number, _base: number): number[] {
  const out: number[] = [];
  const w = x1 - x0;
  const m = (x0 + x1) / 2;
  const cubic = (p0: number, p1: number, p2: number, p3: number, t: number) =>
    (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t * t * p2 + t ** 3 * p3;
  for (let k = 0; k <= 8; k++) {
    const t = k / 8;
    out.push(cubic(x0, x0, m - w * 0.18, m, t) * PPM, cubic(y, y - rise * 0.62, y - rise * 0.92, y - rise, t) * PPM);
  }
  for (let k = 1; k <= 8; k++) {
    const t = k / 8;
    out.push(cubic(m, m + w * 0.18, x1, x1, t) * PPM, cubic(y - rise, y - rise * 0.92, y - rise * 0.62, y, t) * PPM);
  }
  return out;
}

/** A band of arch stones of thickness `t` just above a pointed arch. */
function archBand(x0: number, x1: number, y: number, rise: number, t: number): number[] {
  const inner = archPoints(x0, x1, y, rise, y);
  const outer = archPoints(x0 - t, x1 + t, y, rise + t, y);
  const back: number[] = [];
  for (let i = outer.length - 2; i >= 0; i -= 2) back.push(outer[i], outer[i + 1]);
  return [...inner, ...back];
}

export class ChunkManager {
  private readonly chunks = new Map<number, Chunk>();

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly world: World,
    private readonly track: Track,
    private readonly theme: Theme,
    private readonly layers: WorldLayers,
    private readonly texScale: number,
    private readonly takenCoins: Set<number>,
    private readonly takenPickups: Set<number>,
    private readonly bestX: number,
  ) {}

  /** The leaderboard's record, marked on the road with a flag and the holder's name. */
  private leader: { x: number; label: string } | null = null;

  /** Puts up the record's flag at `x` (meters), labelled `label`. */
  setLeader(x: number, label: string): void {
    this.leader = { x, label };
    const chunk = this.chunks.get(Math.floor(x / CHUNK_M));
    if (chunk) this.placeLeader(chunk.objects);
  }

  private placeLeader(objects: Phaser.GameObjects.GameObject[]): void {
    const { x, label } = this.leader!;
    const gy = this.track.groundY(x) + 0.1;
    this.image(this.layers.props, 'flag-leader', x, gy, objects);
    const text = this.scene.add
      .text(x * PPM, (gy - 3.42) * PPM, label, {
        fontFamily: 'Fredoka, Vazirmatn, sans-serif',
        fontStyle: '700',
        fontSize: `${Math.round(0.34 * PPM)}px`,
        color: '#7a1236',
        stroke: '#ffffff',
        strokeThickness: Math.max(2, Math.round(0.07 * PPM)),
      })
      .setOrigin(0.5)
      .setResolution(Math.max(1, this.texScale));
    this.layers.props.add(text);
    objects.push(text);
  }

  /** Makes sure chunks exist for the visible range [left, right] (meters). */
  update(left: number, right: number): void {
    const first = Math.floor((left - 6) / CHUNK_M);
    const last = Math.floor((right + 20) / CHUNK_M);
    for (let i = first; i <= last; i++) if (!this.chunks.has(i)) this.create(i);
    for (const i of [...this.chunks.keys()]) if (i < first - 1 || i > last + 1) this.destroyChunk(i);
  }

  /** Calls back for every live coin and fuel/repair pickup between x0 and x1 (meters). */
  forPickupsNear(x0: number, x1: number, onCoin: (c: LiveCoin) => void, onPickup: (p: LivePickup) => void): void {
    for (let i = Math.floor(x0 / CHUNK_M); i <= Math.floor(x1 / CHUNK_M); i++) {
      const chunk = this.chunks.get(i);
      if (!chunk) continue;
      for (const c of chunk.coins) onCoin(c);
      for (const p of chunk.pickups) onPickup(p);
    }
  }

  removeCoin(coin: LiveCoin): void {
    this.takenCoins.add(coin.spot.id);
    const chunk = this.chunks.get(Math.floor(coin.spot.x / CHUNK_M));
    if (chunk) chunk.coins = chunk.coins.filter((c) => c !== coin);
  }

  removePickup(pickup: LivePickup): void {
    this.takenPickups.add(pickup.spot.id);
    const chunk = this.chunks.get(Math.floor(pickup.spot.x / CHUNK_M));
    if (chunk) chunk.pickups = chunk.pickups.filter((p) => p !== pickup);
  }

  /** Idle animation for pickups: coins spin, fuel cans and toolboxes bob. */
  animate(time: number): void {
    const t = time / 1000;
    for (const chunk of this.chunks.values()) {
      for (const c of chunk.coins) c.img.scaleX = c.base * (0.2 + 0.8 * Math.abs(Math.cos(t * 2.6 + c.spot.x * 0.35)));
      for (const p of chunk.pickups) {
        const bob = Math.sin(t * 3 + p.spot.x) * 0.07 * PPM;
        p.img.y = p.spot.y * PPM + bob;
        p.halo.y = p.img.y;
        p.halo.setAlpha(0.45 + 0.25 * Math.sin(t * 4));
      }
    }
  }

  destroyAll(): void {
    for (const i of [...this.chunks.keys()]) this.destroyChunk(i);
  }

  private create(index: number): void {
    const x0 = index * CHUNK_M;
    const x1 = x0 + CHUNK_M;
    const objects: Phaser.GameObjects.GameObject[] = [];

    // Physics ground. Ghost vertices (the neighbours' vertices next to the seams) let wheels roll across smoothly.
    const xs = this.track.groundXs(x0 - PHYS_STEP, x1 + PHYS_STEP, PHYS_STEP);
    const inside = xs.filter((x) => x >= x0 - 1e-9 && x <= x1 + 1e-9);
    const prev = xs[xs.indexOf(inside[0]) - 1];
    const next = xs[xs.indexOf(inside[inside.length - 1]) + 1];
    const shape = new Chain(
      inside.map((x) => new Vec2(x, this.track.groundY(x))),
      false,
    );
    shape.setPrevVertex(new Vec2(prev, this.track.groundY(prev)));
    shape.setNextVertex(new Vec2(next, this.track.groundY(next)));
    const body = this.world.createBody({ type: 'static' });
    body.createFixture({ shape, friction: this.theme.friction, userData: 'ground' });

    const rand = mulberry32(hashSeed(this.track.spec.seed, index));
    this.drawGround(x0, x1, rand, objects);
    this.placeProps(x0, x1, rand, objects);
    if (this.theme.front) this.placeFrontRow(x0, x1, objects);

    const coins: LiveCoin[] = [];
    const allCoins = this.track.coins;
    for (let i = lowerBound(allCoins, x0); i < allCoins.length && allCoins[i].x < x1; i++) {
      const spot = allCoins[i];
      if (this.takenCoins.has(spot.id)) continue;
      const key = spot.value > 5 ? 'coin-big' : 'coin';
      const img = this.image(this.layers.items, key, spot.x, spot.y, objects);
      coins.push({ spot, img, base: img.scaleX });
    }

    const pickups: LivePickup[] = [];
    const all = this.track.pickups;
    for (let i = lowerBound(all, x0); i < all.length && all[i].x < x1; i++) {
      const spot = all[i];
      if (this.takenPickups.has(spot.id)) continue;
      const art = PICKUP_ART[spot.kind];
      const halo = this.scene.add.image(spot.x * PPM, spot.y * PPM, art.glow).setScale((1.8 * PPM) / 128);
      this.layers.items.add(halo);
      objects.push(halo);
      const img = this.image(this.layers.items, art.texture, spot.x, spot.y, objects);
      pickups.push({ spot, img, halo });
    }

    this.chunks.set(index, { body, objects, coins, pickups });
  }

  private destroyChunk(index: number): void {
    const chunk = this.chunks.get(index);
    if (!chunk) return;
    this.world.destroyBody(chunk.body);
    for (const o of chunk.objects) o.destroy();
    this.chunks.delete(index);
  }

  private image(
    layer: Phaser.GameObjects.Layer,
    key: string,
    x: number,
    y: number,
    objects: Phaser.GameObjects.GameObject[],
    scale = 1,
  ): Phaser.GameObjects.Image {
    const o = ORIGINS[key] ?? { x: 0.5, y: 0.5 };
    const img = this.scene.add.image(x * PPM, y * PPM, key).setOrigin(o.x, o.y).setScale(scale / this.texScale);
    layer.add(img);
    objects.push(img);
    return img;
  }

  private drawGround(x0: number, x1: number, rand: () => number, objects: Phaser.GameObjects.GameObject[]): void {
    const g = this.theme.ground;
    const track = this.track;
    const a = x0 - 0.12;
    const b = x1 + 0.12;
    const xs: number[] = [];
    for (let x = a; x < b; x += VIS_STEP) xs.push(x);
    xs.push(b);
    const surf = xs.map((x) => track.bedY(x));
    const deepest = Math.max(...surf) + 40;

    const add = (points: number[], color: number) => {
      const poly = this.scene.add.polygon(0, 0, points, color).setOrigin(0, 0);
      this.layers.ground.add(poly);
      objects.push(poly);
    };
    // A band that follows the surface between two depths (meters below ground).
    const band = (top: number, bottom: number | null, color: number) => {
      const p: number[] = [];
      for (let i = 0; i < xs.length; i++) p.push(xs[i] * PPM, (surf[i] + top) * PPM);
      if (bottom === null) {
        p.push(b * PPM, deepest * PPM, a * PPM, deepest * PPM);
      } else {
        for (let i = xs.length - 1; i >= 0; i--) p.push(xs[i] * PPM, (surf[i] + bottom) * PPM);
      }
      add(p, color);
    };

    for (const l of g.layers) band(l.from, l.to, l.color);

    // Pebbles (or shells) in the ground.
    for (let i = 0; i < 18; i++) {
      const x = x0 + rand() * CHUNK_M;
      const depth = 0.7 + rand() * rand() * 5;
      const w = (0.1 + rand() * 0.22) * PPM;
      const col = g.specks[Math.floor(rand() * g.specks.length)];
      const e = this.scene.add.ellipse(x * PPM, (track.bedY(x) + depth) * PPM, w, w * (0.55 + rand() * 0.25), col);
      e.setSmoothness(12);
      this.layers.ground.add(e);
      objects.push(e);
    }

    const fine: number[] = [];
    for (let x = a; x < b; x += 0.07) fine.push(x);
    fine.push(b);
    /** A band whose lower edge is wavy (period in meters). */
    const wavyBand = (top: number, depth: number, wave: number, period: number, color: number) => {
      const p: number[] = [];
      for (const x of fine) p.push(x * PPM, (track.bedY(x) + top) * PPM);
      for (let i = fine.length - 1; i >= 0; i--) {
        const x = fine[i];
        p.push(x * PPM, (track.bedY(x) + depth + wave * Math.abs(Math.sin((x * Math.PI) / period))) * PPM);
      }
      add(p, color);
    };

    switch (g.surface) {
      case 'grass': {
        wavyBand(0, 0.36, 0.07, 0.45, g.topDark);
        // Grass with little blades sticking up from the top edge (fewer as the snow gets deeper).
        const grass: number[] = [];
        for (let x = a; x < b; ) {
          grass.push(x * PPM, (track.bedY(x) - 0.015) * PPM);
          if (rand() < 0.45 * (1 - this.snowAt(x)) && x + 0.2 < b) {
            const w = 0.06 + rand() * 0.07;
            const h = 0.08 + rand() * 0.2;
            const lean = (rand() - 0.5) * 0.08;
            grass.push((x + w * 0.5 + lean) * PPM, (track.bedY(x + w * 0.5) - h) * PPM);
            x += w;
            grass.push(x * PPM, (track.bedY(x) - 0.015) * PPM);
          }
          x += 0.1 + rand() * 0.12;
        }
        grass.push(b * PPM, (track.bedY(b) - 0.015) * PPM);
        for (let i = xs.length - 1; i >= 0; i--) grass.push(xs[i] * PPM, (surf[i] + 0.3) * PPM);
        add(grass, g.top);
        band(0.0, 0.07, g.topLight);
        break;
      }
      case 'asphalt': {
        band(0.3, 0.42, g.topDark); // gravel bed
        band(-0.02, 0.32, g.top); // road
        band(-0.02, 0.05, g.topLight); // curb edge
        // Dashed lane line that follows the road.
        if (g.line !== undefined) {
          const start = Math.ceil(a / 2.4) * 2.4;
          for (let dx = start; dx < b; dx += 2.4) {
            const p: number[] = [];
            const end = Math.min(dx + 1.2, b);
            for (let x = dx; x <= end + 1e-6; x += 0.2) p.push(x * PPM, (track.bedY(x) + 0.13) * PPM);
            for (let x = end; x >= dx - 1e-6; x -= 0.2) p.push(x * PPM, (track.bedY(x) + 0.18) * PPM);
            add(p, g.line);
          }
        }
        break;
      }
      case 'sand': {
        wavyBand(0, 0.3, 0.05, 0.9, g.topDark);
        band(-0.02, 0.26, g.top);
        band(-0.02, 0.05, g.topLight);
        // Ripples in the sand.
        for (let i = 0; i < 10; i++) {
          const x = x0 + rand() * CHUNK_M;
          const e = this.scene.add.ellipse(x * PPM, (track.bedY(x) + 0.12) * PPM, 0.35 * PPM, 0.05 * PPM, g.topDark);
          e.setSmoothness(10);
          this.layers.ground.add(e);
          objects.push(e);
        }
        break;
      }
      case 'cloud': {
        wavyBand(0.2, 0.45, 0.12, 0.7, g.topDark);
        band(-0.02, 0.4, g.top);
        // Puffy bumps along the top.
        for (let x = a + rand() * 0.4; x < b; x += 0.5 + rand() * 0.5) {
          const r = (0.2 + rand() * 0.2) * PPM;
          const c = this.scene.add.circle(x * PPM, (track.bedY(x) + 0.16) * PPM, r, g.top);
          this.layers.ground.add(c);
          objects.push(c);
        }
        break;
      }
    }

    if (this.theme.snow) this.drawSnow(a, b, objects);
    for (const patch of track.dirtIn(a, b)) this.drawDirt(patch, a, b, x0, x1, objects);
    for (const c of track.bumpsIn(a, b)) this.drawBump(c, a, b, objects);

    // Fallen blossom lying on the road.
    if (g.petals) {
      for (let i = 0; i < 30; i++) {
        const x = x0 + rand() * CHUNK_M;
        const col = g.petals[Math.floor(rand() * g.petals.length)];
        const w = 0.05 + rand() * 0.05;
        if (track.bridgeAt(x)) continue;
        const e = this.scene.add.ellipse(x * PPM, (track.bedY(x) + 0.01 + rand() * 0.05) * PPM, w * PPM, w * 0.55 * PPM, col);
        e.setSmoothness(8);
        this.layers.ground.add(e);
        objects.push(e);
      }
    }

    // A few flowers (lots in a garden city), on stalks; none under the snow.
    if (g.flowers) {
      const flowers = Math.floor(rand() * (g.flowerCount ?? 5));
      for (let i = 0; i < flowers; i++) {
        const x = x0 + rand() * CHUNK_M;
        const col = g.flowers[Math.floor(rand() * g.flowers.length)];
        if (track.bridgeAt(x) || this.snowAt(x) > 0.3) continue;
        const y = track.bedY(x);
        const tall = 0.1 + rand() * 0.14;
        if (tall > 0.16) {
          const stalk = this.scene.add.rectangle(x * PPM, (y - tall / 2) * PPM, 0.025 * PPM, tall * PPM, 0x3e8a3a);
          this.layers.ground.add(stalk);
          objects.push(stalk);
        }
        const f = this.scene.add.circle(x * PPM, (y - tall) * PPM, (0.05 + rand() * 0.025) * PPM, col);
        this.layers.ground.add(f);
        objects.push(f);
      }
    }

    for (const bridge of track.bridgesIn(a, b)) this.drawBridge(bridge, a, b, objects);
  }

  /**
   * The part of a mud patch over [a, b]: a wet, lumpy layer on the road, clods on top and splashes down the road's
   * side. Its shape comes from x alone, so a patch that crosses a chunk seam joins up; loose bits belong to the chunk
   * [x0, x1) they're in.
   */
  private drawDirt(patch: DirtPatch, a: number, b: number, x0: number, x1: number, objects: Phaser.GameObjects.GameObject[]): void {
    const track = this.track;
    const l = Math.max(a, patch.x0);
    const r = Math.min(b, patch.x1);
    if (r <= l) return;
    const rand = mulberry32(hashSeed(track.spec.seed ^ 0x51a7, Math.round(patch.x0 * 10)));
    const ph1 = rand() * Math.PI * 2;
    const ph2 = rand() * Math.PI * 2;
    // Thick in the middle, thin at the ends.
    const body = (x: number) => {
      const t = Math.min(1, Math.min(x - patch.x0, patch.x1 - x) / 0.9);
      return t * t * (3 - 2 * t);
    };
    const lump = (x: number) => 0.045 + 0.035 * (0.5 + 0.5 * Math.sin(x * 4.3 + ph1)) + 0.03 * Math.max(0, Math.sin(x * 1.7 + ph2));
    const xs: number[] = [];
    for (let x = l; x < r; x += 0.06) xs.push(x);
    xs.push(r);
    const poly = (top: (x: number) => number, bottom: (x: number) => number, color: number, alpha = 1) => {
      const p: number[] = [];
      for (const x of xs) p.push(x * PPM, top(x) * PPM);
      for (let i = xs.length - 1; i >= 0; i--) p.push(xs[i] * PPM, bottom(xs[i]) * PPM);
      const shape = this.scene.add.polygon(0, 0, p, color, alpha).setOrigin(0, 0);
      this.layers.ground.add(shape);
      objects.push(shape);
    };
    const top = (x: number) => track.bedY(x) - 0.02 - body(x) * lump(x);
    poly(top, (x) => track.bedY(x) + 0.05 + 0.07 * body(x), 0x6b4a2b);
    poly(top, (x) => top(x) + 0.03 * body(x), 0x93714a); // the wet shine on top
    // Clods on top, and splashes down the side of the road.
    const bits: [number, number, number, number, number][] = [];
    for (let i = 0; i < (patch.x1 - patch.x0) * 1.6; i++) {
      const x = patch.x0 + 0.2 + rand() * (patch.x1 - patch.x0 - 0.4);
      bits.push([x, -0.02 - lump(x) * body(x) * 0.85, 0.07 + rand() * 0.06, 0.04 + rand() * 0.03, 0x4f3721]);
    }
    for (let i = 0; i < (patch.x1 - patch.x0) * 2.2; i++) {
      const x = patch.x0 - 0.6 + rand() * (patch.x1 - patch.x0 + 1.2);
      const depth = 0.1 + rand() * rand() * 0.2;
      bits.push([x, depth, 0.05 + rand() * 0.09, 0.035 + rand() * 0.04, 0x7a5634]);
    }
    for (const [x, dy, w, h, color] of bits) {
      if (x < x0 || x >= x1) continue;
      const e = this.scene.add.ellipse(x * PPM, (track.bedY(x) + dy) * PPM, w * PPM, h * PPM, color);
      e.setSmoothness(10);
      this.layers.ground.add(e);
      objects.push(e);
    }
  }

  /** How much snow lies on the ground at x (0 on levels without snow). */
  private snowAt(x: number): number {
    return this.theme.snow ? snowCoverAt(this.theme.snow, x) : 0;
  }

  /**
   * Snow lying on the ground over [a, b]. Where it's thin it lies in patches (in the dips of a gentle wave that
   * depends on x alone, so patches join up across chunk seams); deeper on, it covers everything.
   */
  private drawSnow(a: number, b: number, objects: Phaser.GameObjects.GameObject[]): void {
    const track = this.track;
    if (this.snowAt(a) <= 0 && this.snowAt(b) <= 0) return;
    const depth = (x: number) => {
      const c = this.snowAt(x);
      if (c <= 0) return 0;
      const n = 0.5 + 0.3 * Math.sin(x * 1.31 + 0.6) + 0.2 * Math.sin(x * 0.47 + 2.1);
      const t = Math.max(0, Math.min(1, (c * 1.35 - n) / 0.12));
      return t * (0.05 + 0.09 * c) * (0.88 + 0.12 * Math.sin(x * 6.7));
    };
    const xs: number[] = [];
    for (let x = a; x < b; x += 0.1) xs.push(x);
    xs.push(b);
    const runs: number[][] = [];
    let run: number[] = [];
    for (const x of xs) {
      if (depth(x) > 0.002) run.push(x);
      else if (run.length) {
        runs.push(run);
        run = [];
      }
    }
    if (run.length) runs.push(run);
    const poly = (r: number[], top: (x: number) => number, bottom: (x: number) => number, color: number) => {
      const p: number[] = [];
      for (const x of r) p.push(x * PPM, top(x) * PPM);
      for (let i = r.length - 1; i >= 0; i--) p.push(r[i] * PPM, bottom(r[i]) * PPM);
      const shape = this.scene.add.polygon(0, 0, p, color).setOrigin(0, 0);
      this.layers.ground.add(shape);
      objects.push(shape);
    };
    for (const r of runs) {
      if (r.length < 2) continue;
      // Deep snow buries the grass: the white reaches down over the green band under the road.
      const top = (x: number) => track.bedY(x) - depth(x);
      const bottom = (x: number) => track.bedY(x) + (0.06 + 0.34 * this.snowAt(x)) * Math.min(1, depth(x) / 0.03);
      poly(r, top, bottom, 0xeef3f8);
      poly(r, (x) => bottom(x) - 0.09 * Math.min(1, depth(x) / 0.03), bottom, 0xd3dfea);
      poly(r, top, (x) => top(x) + 0.35 * depth(x), 0xffffff);
    }
  }

  /** The part of a speed bump over [a, b]: yellow and black stripes painted over the hump. */
  private drawBump(c: number, a: number, b: number, objects: Phaser.GameObjects.GameObject[]): void {
    const track = this.track;
    const stripes = 6;
    const w = (2 * BUMP_HALF) / stripes;
    for (let j = 0; j < stripes; j++) {
      const s0 = Math.max(a, c - BUMP_HALF + j * w);
      const s1 = Math.min(b, c - BUMP_HALF + (j + 1) * w);
      if (s1 <= s0) continue;
      const p: number[] = [];
      for (let x = s0; x < s1; x += 0.04) p.push(x * PPM, (track.bedY(x) - 0.02) * PPM);
      p.push(s1 * PPM, (track.bedY(s1) - 0.02) * PPM);
      for (let x = s1; x > s0; x -= 0.04) p.push(x * PPM, (track.bedY(x) + 0.15) * PPM);
      p.push(s0 * PPM, (track.bedY(s0) + 0.15) * PPM);
      const shape = this.scene.add.polygon(0, 0, p, j % 2 === 0 ? 0xf2c12e : 0x25282e).setOrigin(0, 0);
      this.layers.ground.add(shape);
      objects.push(shape);
    }
  }

  /**
   * The part of a stone bridge over [a, b]: the river under it, the piers and arches, and the paved deck you drive on.
   * Each pier and arch belongs to the chunk its left edge is in, so nothing is drawn twice.
   */
  private drawBridge(br: Bridge, a: number, b: number, objects: Phaser.GameObjects.GameObject[]): void {
    const track = this.track;
    const add = (points: number[], color: number) => {
      const poly = this.scene.add.polygon(0, 0, points, color).setOrigin(0, 0);
      this.layers.ground.add(poly);
      objects.push(poly);
    };
    const from = Math.max(a, br.x0);
    const to = Math.min(b, br.x1);
    const xs: number[] = [];
    for (let x = from; x < to; x += 0.25) xs.push(x);
    xs.push(to);
    const deckY = (x: number) => -deck(br, x);
    const under = 0.7; // deck thickness down to the crown of the arches

    // River: from its surface down to the valley floor, wherever the floor is below the water.
    const waterY = -br.water;
    const water: number[] = [];
    for (const x of xs) water.push(x * PPM, waterY * PPM);
    for (let i = xs.length - 1; i >= 0; i--) water.push(xs[i] * PPM, Math.max(waterY, track.bedY(xs[i])) * PPM);
    add(water, 0x4f9ec4);
    const shine: number[] = [];
    for (const x of xs) shine.push(x * PPM, waterY * PPM);
    for (let i = xs.length - 1; i >= 0; i--) shine.push(xs[i] * PPM, (track.bedY(xs[i]) > waterY + 0.08 ? waterY + 0.08 : waterY) * PPM);
    add(shine, 0xa9def2);

    const brick = 0xc9955a;
    const brickDark = 0xa8763f;
    const recess = 0x6b4a2a;
    const n = Math.round((br.x1 - br.x0) / br.span);
    const pier = (i: number) => br.x0 + i * br.span;
    const pierW = (i: number) => (i === 0 || i === n ? 1.4 : 0.9);
    const owns = (x: number) => x >= a && x < b;

    for (let i = 0; i <= n; i++) {
      // Pier, from under the deck down into the valley floor
      const px = pier(i);
      if (!owns(px)) continue;
      const w = pierW(i);
      const l = i === 0 ? px - 0.2 : px - w / 2;
      const r = i === n ? px + 0.2 : px + w / 2;
      const top = (x: number) => (deckY(x) + under) * PPM;
      const bottom = Math.max(track.bedY(l), track.bedY(r), track.bedY(px)) + 0.4;
      add([l * PPM, top(l), r * PPM, top(r), r * PPM, bottom * PPM, l * PPM, bottom * PPM], brickDark);
      // Stone course at the waterline
      add([l * PPM, (waterY - 0.25) * PPM, r * PPM, (waterY - 0.25) * PPM, r * PPM, (waterY + 0.05) * PPM, l * PPM, (waterY + 0.05) * PPM], 0xdcc39a);
      // Small arched niche above the pier, as on the old bridges' upper gallery
      if (i > 0 && i < n) {
        const ny = deckY(px) + under + 0.15;
        add(archPoints(px - 0.2, px + 0.2, ny + 0.75, 0.45, ny + 0.75), recess);
      }
    }

    for (let i = 0; i < n; i++) {
      // The wall over each arch (its underside is a pointed arch), down to where the arch springs
      const l = pier(i) + pierW(i) / 2;
      const r = pier(i + 1) - pierW(i + 1) / 2;
      if (!owns(l) || r <= l) continue;
      const mid = (l + r) / 2;
      const crown = deckY(mid) + under + 0.05;
      const spring = Math.min(waterY - 0.15, crown + (r - l) * 0.85);
      const rise = spring - crown;
      const pts: number[] = [];
      for (let k = 0; k <= 8; k++) {
        const x = l + ((r - l) * k) / 8;
        pts.push(x * PPM, (deckY(x) + under - 0.02) * PPM);
      }
      pts.push(...archPoints(r, l, spring, rise, spring));
      add(pts, brick);
      // A darker band where the arch's stones are
      add(archBand(l, r, spring, rise, 0.16), brickDark);
    }

    // Deck: paving on top, the deck's edge below it
    const deckPts: number[] = [];
    for (const x of xs) deckPts.push(x * PPM, (deckY(x) - 0.02) * PPM);
    for (let i = xs.length - 1; i >= 0; i--) deckPts.push(xs[i] * PPM, (deckY(xs[i]) + under) * PPM);
    add(deckPts, brick);
    const paving: number[] = [];
    for (const x of xs) paving.push(x * PPM, (deckY(x) - 0.03) * PPM);
    for (let i = xs.length - 1; i >= 0; i--) paving.push(xs[i] * PPM, (deckY(xs[i]) + 0.1) * PPM);
    add(paving, 0xe3c08c);
    const ledge: number[] = [];
    for (const x of xs) ledge.push(x * PPM, (deckY(x) + under - 0.14) * PPM);
    for (let i = xs.length - 1; i >= 0; i--) ledge.push(xs[i] * PPM, (deckY(xs[i]) + under - 0.04) * PPM);
    add(ledge, 0xdcb27a);
  }

  private placeProps(x0: number, x1: number, rand: () => number, objects: Phaser.GameObjects.GameObject[]): void {
    const track = this.track;
    const weights = this.theme.props;
    const kinds = Object.keys(weights);
    const total = kinds.reduce((s, k) => s + weights[k], 0);

    const [gapMin, gapMax] = this.theme.propGap ?? [3, 12];
    for (let x = x0 + rand() * 4; x < x1; x += gapMin + rand() * (gapMax - gapMin)) {
      let r = rand() * total;
      let kind = kinds[0];
      for (const k of kinds) {
        r -= weights[k];
        if (r <= 0) {
          kind = k;
          break;
        }
      }
      const info = PROP_INFO[kind] ?? { sink: 0.2 };
      const steep = Math.abs(track.slope(x)) > 0.5;
      if (steep && !info.steep && !info.float) continue;
      if (x > -2 && x < 9) continue; // keep the start gate clear
      if (track.bridgeAt(x - 2) || track.bridgeAt(x + 2)) continue; // nothing grows on a bridge
      const [lo, hi] = info.scale ?? [0.75, 1.3];
      const scale = lo + rand() * (hi - lo);
      const lift = info.float ? info.float[0] + rand() * (info.float[1] - info.float[0]) : 0;
      // Up in the snow, trees, houses and rocks wear it too.
      const snowy = this.theme.snow && rand() < this.snowAt(x) * 1.25 - 0.1 && this.scene.textures.exists(`${kind}-snow`);
      const img = this.image(this.layers.props, snowy ? `${kind}-snow` : kind, x, track.groundY(x) + info.sink - lift, objects, scale);
      // Buildings and lamps keep their orientation; nature gets mirrored for variety.
      if (rand() < 0.5 && !['lamp', 'building', 'building2', 'sandhouse', 'lifeguard', ...IRAN_FIXED_PROPS].includes(kind)) img.setFlipX(true);
      const shade = 0.85 + rand() * 0.15;
      img.setTint(Phaser.Display.Color.GetColor(255 * shade, 255 * shade, 255 * shade));
    }

    // Distance signs every 100 m.
    for (let m = Math.ceil(x0 / 100) * 100; m < x1; m += 100) {
      if (m <= 0) continue;
      const gy = track.groundY(m) + 0.1;
      this.image(this.layers.props, 'sign', m, gy, objects);
      this.signText(m, gy - 1.56, objects);
    }

    // A warning sign before each speed bump.
    for (const c of track.bumpsIn(x0 + 12, x1 + 16)) {
      const sx = c - 14;
      if (sx >= x0 && sx < x1) this.image(this.layers.props, 'bumpsign', sx, track.groundY(sx) + 0.1, objects);
    }

    if (this.bestX > 20 && this.bestX >= x0 && this.bestX < x1) {
      this.image(this.layers.props, 'flag-best', this.bestX, track.groundY(this.bestX) + 0.1, objects);
    }
    if (this.leader && this.leader.x >= x0 && this.leader.x < x1) this.placeLeader(objects);

    if (x0 <= 6 && 6 < x1) this.image(this.layers.props, 'gate', 6, 0.05, objects);
    if (x0 <= -12 && -12 < x1) this.image(this.layers.props, 'fence', -12.4, 0.1, objects);
  }

  /**
   * The distance on a sign whose board has its middle at `m`, `y` (meters): a big number with a small "m" next to it,
   * on the side the language reads on to (left in Persian), made to fit the board. They're two texts because of Phaser's
   * `rtl`: drawn finer than a pixel a pixel, as on phones, it slides a right-to-left text out of its own picture, and
   * the signs there lost their numbers.
   */
  private signText(m: number, y: number, objects: Phaser.GameObjects.GameObject[]): void {
    const write = (text: string, size: number) => {
      const label = this.scene.add
        .text(0, 0, text, { fontFamily: 'Fredoka, Vazirmatn, sans-serif', fontStyle: '700', fontSize: `${Math.round(size * PPM)}px`, color: '#5a3612' })
        .setOrigin(0.5)
        .setResolution(Math.max(1, this.texScale));
      this.layers.props.add(label);
      objects.push(label);
      return label;
    };
    const number = write(num(m, { useGrouping: false }), 0.42);
    const unit = write(t('m'), 0.27);
    const gap = 0.07 * PPM;
    const width = number.width + gap + unit.width;
    const scale = Math.min(1, (1.24 * PPM) / width);
    const side = isFa ? -1 : 1;
    /** How far a text's baseline is below its middle. */
    const baseline = (text: Phaser.GameObjects.Text) => text.getTextMetrics().ascent - text.height / 2;
    number.setScale(scale).setPosition(m * PPM - (side * scale * (width - number.width)) / 2, y * PPM);
    unit.setScale(scale).setPosition(m * PPM + (side * scale * (width - unit.width)) / 2, y * PPM + scale * (baseline(number) - baseline(unit)));
  }

  /**
   * The near row of trees, drawn in front of the car: they stand on the near verge, a little below the road, and
   * look bigger and a shade darker for being closer. With the trees behind the road, the car drives between them.
   * The road is cut into slots of `every` meters with at most one tree each, placed so that two trees are never
   * closer than `gap`; each slot has its own random numbers, so chunk seams don't matter.
   */
  private placeFrontRow(x0: number, x1: number, objects: Phaser.GameObjects.GameObject[]): void {
    const row = this.theme.front;
    if (!row) return;
    const track = this.track;
    const kinds = Object.keys(row.props);
    const total = kinds.reduce((s, k) => s + row.props[k], 0);
    for (let k = Math.floor(x0 / row.every); k * row.every < x1; k++) {
      const rand = mulberry32(hashSeed(track.spec.seed ^ 0x0f0e, k));
      const x = k * row.every + rand() * (row.every - row.gap);
      if (x < x0 || x >= x1 || rand() > (row.chance ?? 1)) continue;
      let r = rand() * total;
      let kind = kinds[0];
      for (const name of kinds) {
        r -= row.props[name];
        if (r <= 0) {
          kind = name;
          break;
        }
      }
      if (x > -4 && x < 12) continue; // keep the start gate and the lights in view
      if (track.bridgeAt(x - 2) || track.bridgeAt(x + 2)) continue;
      const scale = row.scale[0] + rand() * (row.scale[1] - row.scale[0]);
      const shade = 0.72 + rand() * 0.12;
      const img = this.image(this.layers.front, kind, x, track.groundY(x) + row.drop, objects, scale);
      img.setFlipX(rand() < 0.5);
      img.setTint(Phaser.Display.Color.GetColor(255 * shade, 255 * shade, 255 * shade));
    }
  }
}
