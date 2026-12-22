import Phaser from 'phaser';
import { mulberry32 } from '../world/rng';
import { pixelTexture, tileDensity } from './textures';
import type { WeatherSpec } from './theme';

// Changing weather for levels that have it (Rasht): spells of sun, cloud, rain and downpours, one after another.
// The order and length of the spells come from the level's seed and count from the green light, so every run
// gets the same weather at the same moment. Rain falls in screen space, on its own camera above everything;
// it darkens the scene, brings storm clouds over the backdrop, and makes the road slippery while it's wet.

export type Sky = WeatherSpec['start'];

/** How each kind of weather looks: storm clouds (0..1), rain (0..1), and how much darker the scene gets. */
const LOOK: Record<Sky, { cloud: number; rain: number; dark: number }> = {
  sunny: { cloud: 0, rain: 0, dark: 0 },
  cloudy: { cloud: 0.7, rain: 0, dark: 0.08 },
  rain: { cloud: 0.85, rain: 0.42, dark: 0.14 },
  storm: { cloud: 1, rain: 1, dark: 0.28 },
};

interface Spell {
  sky: Sky;
  /** Run time (s) when it ends. */
  until: number;
}

function drawRain(ctx: CanvasRenderingContext2D, size: number, seed: number, count: number): void {
  const rand = mulberry32(seed);
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 16 + rand() * 22;
    ctx.strokeStyle = `rgba(225, 235, 246, ${0.35 + rand() * 0.35})`;
    ctx.lineWidth = 1.2 + rand() * 0.9;
    for (const dx of [0, -size, size]) {
      for (const dy of [0, -size, size]) {
        ctx.beginPath();
        ctx.moveTo(x + dx, y + dy);
        ctx.lineTo(x + dx - len * 0.22, y + dy + len);
        ctx.stroke();
      }
    }
  }
}

export class Weather {
  cloud: number;
  rain: number;
  dark: number;
  /** How wet the road is (0..1): it gets wet quickly in the rain and dries slowly. */
  wet: number;
  /** Called when a new spell of weather starts during a run. */
  onChange: ((sky: Sky) => void) | null = null;
  onThunder: (() => void) | null = null;

  private readonly spells: Spell[] = [];
  private readonly rand: () => number;
  private index = 0;
  private time = 0;
  private flash = 0;
  private flashTimer = 3;
  private objects: Phaser.GameObjects.GameObject[] = [];
  private shade: Phaser.GameObjects.Rectangle | null = null;
  private light: Phaser.GameObjects.Rectangle | null = null;
  private drops: { tile: Phaser.GameObjects.TileSprite; speed: number; alpha: number }[] = [];

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Layer,
    private readonly spec: WeatherSpec,
    seed: number,
  ) {
    this.rand = mulberry32(seed ^ 0x51ed27);
    let t = 0;
    let sky = spec.start;
    for (let i = 0; i < 120; i++) {
      t += 14 + this.rand() * 16;
      this.spells.push({ sky, until: t });
      sky = this.next(sky);
    }
    const look = LOOK[spec.start];
    this.cloud = look.cloud;
    this.rain = look.rain;
    this.dark = look.dark;
    this.wet = look.rain > 0 ? 1 : 0;
  }

  /** A different kind of weather from the one before, by the level's odds. */
  private next(prev: Sky): Sky {
    const options = (Object.entries(this.spec.odds) as [Sky, number][]).filter(([k, w]) => k !== prev && w > 0);
    const total = options.reduce((s, [, w]) => s + w, 0);
    let r = this.rand() * total;
    for (const [k, w] of options) {
      r -= w;
      if (r <= 0) return k;
    }
    return options[0]?.[0] ?? prev;
  }

  get sky(): Sky {
    return this.spells[this.index].sky;
  }

  /** Development tool: switch to a kind of weather right away. */
  debugSet(sky: Sky): void {
    this.spells[this.index].sky = sky;
    const look = LOOK[sky];
    this.cloud = look.cloud;
    this.rain = look.rain;
    this.dark = look.dark;
    this.wet = look.rain > 0 ? 1 : 0;
    this.flash = sky === 'storm' ? 1 : 0;
    this.render();
  }

  /** Grip on the road compared with dry (1). */
  get grip(): number {
    return 1 - this.spec.wetGrip * this.wet;
  }

  /** (Re)builds the rain and shade for a W x H screen, `detail` times as fine as the one it's designed for (quality.ts). */
  build(W: number, H: number, detail: number): void {
    for (const o of this.objects) o.destroy();
    this.objects = [];
    this.drops = [];
    const { scene } = this;
    this.shade = scene.add.rectangle(0, 0, W, H, 0x2c3a4a).setOrigin(0, 0).setAlpha(0);
    this.add(this.shade);
    const scale = Math.max(1, H / detail / 700);
    for (const [key, seed, count, size, speed, alpha] of [
      ['rain-far', 21, 46, 0.8, 900, 0.65],
      ['rain-near', 37, 22, 1.35, 1500, 0.9],
    ] as [string, number, number, number, number, number][]) {
      const s = scale * size * detail;
      const density = tileDensity(s);
      pixelTexture(scene, key, 256, 256, (c) => drawRain(c, 256, seed, count), density);
      const tile = scene.add
        .tileSprite(0, 0, W, H, key)
        .setOrigin(0, 0)
        .setTileScale(s / density)
        .setAlpha(0);
      this.add(tile);
      // (In the texture's own pixels.)
      this.drops.push({ tile, speed: speed * scale * density, alpha });
    }
    this.light = scene.add.rectangle(0, 0, W, H, 0xffffff).setOrigin(0, 0).setAlpha(0);
    this.add(this.light);
    this.render();
  }

  /** `running`: the run's clock is going (the weather only moves on during a run). */
  update(dt: number, running: boolean): void {
    if (running) {
      this.time += dt;
      while (this.index < this.spells.length - 1 && this.time >= this.spells[this.index].until) {
        this.index++;
        this.onChange?.(this.sky);
      }
      if (this.sky === 'storm') {
        this.flashTimer -= dt;
        if (this.flashTimer <= 0) {
          this.flashTimer = 5 + this.rand() * 9;
          this.flash = 1;
          this.onThunder?.();
        }
      }
    }
    const target = LOOK[this.sky];
    const k = 1 - Math.exp(-dt / 2.5);
    this.cloud += (target.cloud - this.cloud) * k;
    this.rain += (target.rain - this.rain) * k;
    this.dark += (target.dark - this.dark) * k;
    this.wet = this.rain > 0.08 ? Math.min(1, this.wet + dt * 0.3 * this.rain) : Math.max(0, this.wet - dt * 0.035);
    this.flash = Math.max(0, this.flash - dt * 4);
    for (const d of this.drops) {
      d.tile.tilePositionY -= d.speed * dt;
      d.tile.tilePositionX += d.speed * 0.22 * dt;
    }
    this.render();
  }

  private render(): void {
    this.shade?.setAlpha(this.dark);
    // A double flicker for lightning.
    this.light?.setAlpha(this.flash > 0.5 ? 0.45 * (this.flash - 0.5) * 2 : this.flash > 0.2 ? 0.12 : 0);
    for (const d of this.drops) d.tile.setAlpha(Math.min(1, this.rain * 1.15) * d.alpha);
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
