import Phaser from 'phaser';
import { mulberry32 } from '../world/rng';
import { snowfallAt, type SnowSpec } from '../world/snow';
import { pixelTexture, tileDensity, type Draw } from './textures';

// Falling snow for levels whose weather comes with the distance driven (Deylaman). Like the rain, it falls in
// screen space on the weather camera above everything: three layers of flakes (far, middle, near), a white haze
// that thickens into a whiteout in heavy snow, and a little grey in the light.

export type SnowSky = 'clear' | 'light' | 'heavy';

/** Soft round flakes scattered over a tileable square. */
function drawFlakes(ctx: CanvasRenderingContext2D, size: number, seed: number, count: number, r0: number, r1: number): void {
  const rand = mulberry32(seed);
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = r0 + rand() * (r1 - r0);
    const a = 0.65 + rand() * 0.35;
    for (const dx of [0, -size, size]) {
      for (const dy of [0, -size, size]) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx < -r || cx > size + r || cy < -r || cy > size + r) continue;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
        g.addColorStop(0, `rgba(255, 255, 255, ${a})`);
        g.addColorStop(0.55, `rgba(250, 252, 255, ${a * 0.85})`);
        g.addColorStop(1, 'rgba(245, 248, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

interface FlakeLayer {
  tile: Phaser.GameObjects.TileSprite;
  /** Falling speed (px/s at a 700 px tall screen). */
  fall: number;
  /** Sideways drift in the wind, at full snow. */
  wind: number;
  /** Snow (0..1) at which this layer starts to show, and where it is fully in. */
  from: number;
  full: number;
  alpha: number;
  /** The texture's pixels per unit of the drawing. */
  density: number;
}

export class Snowfall {
  /** How hard it snows (0..1), eased towards the road's snow where the car is. */
  snow = 0;
  /** How cloudy it is (0..1). */
  cloud = 0;
  /** Called when the snow sets in, gets heavy, or stops. */
  onChange: ((sky: SnowSky) => void) | null = null;

  private sky: SnowSky = 'clear';
  private time = 0;
  private scale = 1;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private haze: Phaser.GameObjects.Rectangle | null = null;
  private shade: Phaser.GameObjects.Rectangle | null = null;
  private layers: FlakeLayer[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Layer,
    private readonly spec: SnowSpec,
    startX: number,
  ) {
    const at = snowfallAt(spec, startX);
    this.snow = at.snow;
    this.cloud = at.cloud;
    this.sky = this.kind(this.snow);
  }

  /** (Re)builds the flakes and haze for a W x H screen, `detail` times as fine as the one they're designed for (quality.ts). */
  build(W: number, H: number, detail: number): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.layers = [];
    const { scene } = this;
    this.scale = Math.max(1, H / detail / 700);
    this.shade = scene.add.rectangle(0, 0, W, H, 0x4a5868).setOrigin(0, 0).setAlpha(0);
    this.add(this.shade);
    const flakes: [string, Draw, number, number, number, number, number, number][] = [
      ['snow-far', (c) => drawFlakes(c, 256, 51, 70, 1.4, 2.6), 0.9, 55, 70, 0.02, 0.25, 0.9],
      ['snow-mid', (c) => drawFlakes(c, 256, 67, 26, 2.6, 4.2), 1.1, 95, 130, 0.12, 0.5, 0.95],
      ['snow-near', (c) => drawFlakes(c, 256, 83, 9, 4.5, 7.5), 1.25, 170, 260, 0.45, 0.85, 1],
    ];
    for (const [key, draw, size, fall, wind, from, full, alpha] of flakes) {
      const s = size * this.scale * detail;
      const density = tileDensity(s);
      pixelTexture(scene, key, 256, 256, draw, density);
      const tile = scene.add
        .tileSprite(0, 0, W, H, key)
        .setOrigin(0, 0)
        .setTileScale(s / density)
        .setAlpha(0);
      this.add(tile);
      this.layers.push({ tile, fall, wind, from, full, alpha, density });
    }
    this.haze = scene.add.rectangle(0, 0, W, H, 0xe9eff5).setOrigin(0, 0).setAlpha(0);
    this.add(this.haze);
    this.render();
  }

  /** Moves the weather on: `x` is where the car is (meters from the start). */
  update(dt: number, x: number): void {
    const at = snowfallAt(this.spec, x);
    const k = 1 - Math.exp(-dt / 1.6);
    this.snow += (at.snow - this.snow) * k;
    this.cloud += (at.cloud - this.cloud) * k;
    const kind = this.kind(this.snow);
    if (kind !== this.sky) {
      this.sky = kind;
      this.onChange?.(kind);
    }
    this.time += dt;
    const sway = Math.sin(this.time * 0.9) * 0.35 + Math.sin(this.time * 0.37) * 0.25;
    for (const l of this.layers) {
      const gust = 0.25 + 0.75 * this.snow;
      const px = this.scale * l.density * dt;
      l.tile.tilePositionY -= l.fall * (0.8 + 0.5 * this.snow) * px;
      l.tile.tilePositionX -= l.wind * gust * (0.55 + sway) * px;
    }
    this.render();
  }

  /** Snow sets in at 0.08 and counts as heavy from 0.7 (with a margin, so it doesn't flicker between). */
  private kind(snow: number): SnowSky {
    const prev = this.sky;
    if (snow > 0.7 || (prev === 'heavy' && snow > 0.6)) return 'heavy';
    if (snow > 0.08 || (prev !== 'clear' && snow > 0.04)) return 'light';
    return 'clear';
  }

  private render(): void {
    this.shade?.setAlpha(0.16 * this.cloud);
    this.haze?.setAlpha(0.3 * Math.pow(this.snow, 1.6));
    for (const l of this.layers) {
      const t = Math.max(0, Math.min(1, (this.snow - l.from) / (l.full - l.from)));
      l.tile.setAlpha(t * l.alpha);
    }
  }

  private add(o: Phaser.GameObjects.GameObject): void {
    this.layer.add(o);
    this.objects.push(o);
  }

  destroy(): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
  }
}
