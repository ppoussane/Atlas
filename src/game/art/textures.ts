import Phaser from 'phaser';
import { PPM } from '../../config';
import { t } from '../../i18n';

// All art is drawn with the Canvas 2D API at startup, so the prototype needs
// no image files. Real artwork (or admin-uploaded car bodies) can replace any
// of these textures later without touching game logic.

const TAU = Math.PI * 2;

/** Where each world texture's anchor sits, as a 0..1 fraction of its size. */
export const ORIGINS: Record<string, { x: number; y: number }> = {};

export type Draw = (ctx: CanvasRenderingContext2D) => void;

/**
 * Creates a texture measured in meters. `ctx` is pre-scaled so drawing code
 * works in meters, with (0, 0) at the anchor point (ox, oy).
 */
export function meterTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  ox: number,
  oy: number,
  texScale: number,
  draw: Draw,
): void {
  const s = PPM * texScale;
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const tex = scene.textures.createCanvas(key, Math.ceil(w * s), Math.ceil(h * s));
  if (!tex) throw new Error(`Could not create texture ${key}`);
  const ctx = tex.context;
  ctx.save();
  ctx.scale(s, s);
  ctx.translate(ox, oy);
  draw(ctx);
  ctx.restore();
  tex.refresh();
  ORIGINS[key] = { x: ox / w, y: oy / h };
}

/** Creates a texture measured in screen pixels; with a `density`, that many of them to each unit of the drawing. */
export function pixelTexture(scene: Phaser.Scene, key: string, w: number, h: number, draw: Draw, density = 1): void {
  if (scene.textures.exists(key)) scene.textures.remove(key);
  const pw = Math.max(1, Math.round(w * density));
  const ph = Math.max(1, Math.round(h * density));
  const tex = scene.textures.createCanvas(key, pw, ph);
  if (!tex) throw new Error(`Could not create texture ${key}`);
  const ctx = tex.context;
  ctx.save();
  ctx.scale(pw / w, ph / h);
  draw(ctx);
  ctx.restore();
  tex.refresh();
}

/** The density for a texture that repeats, shown `scale` times as big: a power of two, so that it repeats smoothly. */
export const tileDensity = (scale: number): number => (scale > 2.6 ? 4 : scale > 1.3 ? 2 : 1);

function circle(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function starPath(ctx: CanvasRenderingContext2D, spikes: number, outer: number, inner: number): void {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (spikes * 2)) * TAU - Math.PI / 2;
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

function drawCoin(ctx: CanvasRenderingContext2D, r: number, gem: boolean): void {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#fff4b8');
  g.addColorStop(0.45, '#ffcd2e');
  g.addColorStop(1, '#d08600');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = r * 0.1;
  ctx.strokeStyle = '#9c5d00';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.7, 0, TAU);
  const g2 = ctx.createRadialGradient(r * 0.2, r * 0.25, r * 0.05, 0, 0, r * 0.75);
  g2.addColorStop(0, '#ffdb55');
  g2.addColorStop(1, '#eca000');
  ctx.fillStyle = g2;
  ctx.fill();
  ctx.lineWidth = r * 0.05;
  ctx.strokeStyle = 'rgba(150, 85, 0, 0.6)';
  ctx.stroke();

  if (gem) {
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.46);
    ctx.lineTo(r * 0.36, -r * 0.08);
    ctx.lineTo(0, r * 0.46);
    ctx.lineTo(-r * 0.36, -r * 0.08);
    ctx.closePath();
    const gg = ctx.createLinearGradient(-r * 0.3, -r * 0.4, r * 0.3, r * 0.4);
    gg.addColorStop(0, '#ff9db4');
    gg.addColorStop(0.5, '#e8264f');
    gg.addColorStop(1, '#8f0f2c');
    ctx.fillStyle = gg;
    ctx.fill();
    ctx.lineWidth = r * 0.06;
    ctx.strokeStyle = '#6d0a20';
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.36, -r * 0.08);
    ctx.lineTo(r * 0.36, -r * 0.08);
    ctx.strokeStyle = 'rgba(255, 220, 230, 0.7)';
    ctx.lineWidth = r * 0.04;
    ctx.stroke();
  } else {
    starPath(ctx, 5, r * 0.42, r * 0.18);
    ctx.fillStyle = '#fff1a6';
    ctx.fill();
    ctx.lineWidth = r * 0.05;
    ctx.strokeStyle = '#c27a00';
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.ellipse(-r * 0.3, -r * 0.45, r * 0.36, r * 0.14, -0.6, 0, TAU);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.fill();
}

function drawFuelCan(ctx: CanvasRenderingContext2D): void {
  const w = 0.5;
  const h = 0.62;
  const top = -h / 2 + 0.05;
  ctx.lineJoin = 'round';

  // handle
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 0.03, top - 0.12, 0.28, 0.17, 0.05);
  ctx.fillStyle = '#c4261e';
  ctx.fill();
  ctx.lineWidth = 0.03;
  ctx.strokeStyle = '#6e110d';
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 0.085, top - 0.075, 0.17, 0.065, 0.03);
  ctx.fillStyle = '#3b0a08';
  ctx.fill();

  // spout cap
  ctx.beginPath();
  ctx.roundRect(w / 2 - 0.17, top - 0.1, 0.12, 0.12, 0.025);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.strokeStyle = '#8a6400';
  ctx.stroke();

  // body
  ctx.beginPath();
  ctx.roundRect(-w / 2, top, w, h, 0.07);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  g.addColorStop(0, '#ff6a52');
  g.addColorStop(0.45, '#e5352b');
  g.addColorStop(1, '#ae1c18');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = '#6e110d';
  ctx.stroke();

  // embossed X
  ctx.beginPath();
  ctx.moveTo(-w / 2 + 0.08, top + 0.08);
  ctx.lineTo(w / 2 - 0.08, top + h - 0.08);
  ctx.moveTo(w / 2 - 0.08, top + 0.08);
  ctx.lineTo(-w / 2 + 0.08, top + h - 0.08);
  ctx.strokeStyle = 'rgba(110, 17, 13, 0.35)';
  ctx.lineWidth = 0.04;
  ctx.stroke();

  // droplet badge
  const cy = top + h / 2;
  circle(ctx, 0, cy, 0.14, '#fff6ee');
  ctx.beginPath();
  ctx.moveTo(0, cy - 0.095);
  ctx.bezierCurveTo(0.075, cy - 0.01, 0.08, cy + 0.04, 0, cy + 0.085);
  ctx.bezierCurveTo(-0.08, cy + 0.04, -0.075, cy - 0.01, 0, cy - 0.095);
  ctx.fillStyle = '#e5352b';
  ctx.fill();

  // gloss
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 0.05, top + 0.06, 0.05, h - 0.14, 0.025);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fill();
}

function drawToolbox(ctx: CanvasRenderingContext2D): void {
  const w = 0.7;
  const top = -0.14;
  const bottom = 0.28;
  ctx.lineJoin = 'round';

  // Handle
  ctx.beginPath();
  ctx.moveTo(-0.17, top);
  ctx.lineTo(-0.17, top - 0.1);
  ctx.quadraticCurveTo(-0.17, top - 0.16, -0.11, top - 0.16);
  ctx.lineTo(0.11, top - 0.16);
  ctx.quadraticCurveTo(0.17, top - 0.16, 0.17, top - 0.1);
  ctx.lineTo(0.17, top);
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = '#2b2f36';
  ctx.stroke();

  // Box
  ctx.beginPath();
  ctx.roundRect(-w / 2, top + 0.08, w, bottom - top - 0.08, 0.05);
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, '#5cb0ff');
  g.addColorStop(1, '#1b5fbd');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.03;
  ctx.strokeStyle = '#0c3772';
  ctx.stroke();

  // Lid
  ctx.beginPath();
  ctx.roundRect(-w / 2 - 0.025, top - 0.02, w + 0.05, 0.13, 0.04);
  ctx.fillStyle = '#2477dc';
  ctx.fill();
  ctx.stroke();

  // Latch
  ctx.beginPath();
  ctx.roundRect(-0.05, top + 0.07, 0.1, 0.07, 0.015);
  ctx.fillStyle = '#ffd23f';
  ctx.fill();
  ctx.lineWidth = 0.02;
  ctx.strokeStyle = '#8a6400';
  ctx.stroke();

  // Wrench badge
  const cy = top + 0.28;
  circle(ctx, 0, cy, 0.105, '#ffffff');
  ctx.save();
  ctx.translate(0.01, cy + 0.005);
  ctx.rotate(-Math.PI / 4);
  ctx.fillStyle = '#1b5fbd';
  ctx.beginPath();
  ctx.roundRect(-0.02, -0.018, 0.12, 0.036, 0.018);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-0.03, 0, 0.05, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-0.09, -0.015, 0.055, 0.03);
  ctx.restore();

  // Gloss
  ctx.beginPath();
  ctx.roundRect(-w / 2 + 0.05, top + 0.13, 0.05, bottom - top - 0.2, 0.025);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
  ctx.fill();
}

function canopy(ctx: CanvasRenderingContext2D, blobs: [number, number, number][], dark: string, mid: string, light: string): void {
  for (const [x, y, r] of blobs) circle(ctx, x, y, r, dark);
  for (const [x, y, r] of blobs) circle(ctx, x - r * 0.08, y - r * 0.12, r * 0.86, mid);
  for (const [x, y, r] of blobs) circle(ctx, x - r * 0.3, y - r * 0.35, r * 0.38, light);
}

function trunk(ctx: CanvasRenderingContext2D, height: number, base: number, top: number, color: string): void {
  ctx.beginPath();
  ctx.moveTo(-base, 0.05);
  ctx.lineTo(-top, -height);
  ctx.lineTo(top, -height);
  ctx.lineTo(base, 0.05);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function drawPine(ctx: CanvasRenderingContext2D): void {
  trunk(ctx, 0.9, 0.12, 0.08, '#6b3f22');
  const tiers: [number, number, number][] = [
    [1.15, -0.55, -2.35],
    [0.95, -1.45, -3.2],
    [0.7, -2.35, -4.25],
  ];
  for (const [hw, base, tip] of tiers) {
    ctx.beginPath();
    ctx.moveTo(-hw, base);
    ctx.quadraticCurveTo(0, base + 0.18, hw, base);
    ctx.lineTo(0, tip);
    ctx.closePath();
    ctx.fillStyle = '#2f7f49';
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(0, tip);
    ctx.lineTo(hw + 0.1, base + 0.2);
    ctx.lineTo(0, base + 0.2);
    ctx.closePath();
    ctx.fillStyle = '#23663a';
    ctx.fill();
    ctx.restore();
  }
}

function drawRock(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(-0.66, 0.04);
  ctx.lineTo(-0.56, -0.34);
  ctx.lineTo(-0.24, -0.6);
  ctx.lineTo(0.18, -0.64);
  ctx.lineTo(0.54, -0.42);
  ctx.lineTo(0.68, 0.04);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -0.64, 0, 0);
  g.addColorStop(0, '#b9bfc5');
  g.addColorStop(1, '#868d95');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = '#596068';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-0.48, -0.32);
  ctx.lineTo(-0.22, -0.54);
  ctx.lineTo(0.12, -0.56);
  ctx.lineTo(-0.1, -0.38);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.fill();
}

function drawSign(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#7a4b2a';
  ctx.fillRect(-0.06, -1.3, 0.12, 1.35);
  ctx.beginPath();
  ctx.roundRect(-0.72, -1.88, 1.44, 0.64, 0.09);
  ctx.fillStyle = '#f7e1ad';
  ctx.fill();
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = '#8b5a2b';
  ctx.stroke();
  circle(ctx, -0.6, -1.76, 0.025, '#8b5a2b');
  circle(ctx, 0.6, -1.76, 0.025, '#8b5a2b');
}

/** A warning sign before a speed bump: a red triangle with a hump on it. */
function drawBumpSign(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#8f969f';
  ctx.fillRect(-0.035, -1.5, 0.07, 1.55);
  const tri = (h: number, y: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, y - h);
    ctx.lineTo(h * 0.577, y);
    ctx.lineTo(-h * 0.577, y);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ctx.lineJoin = 'round';
  tri(0.86, -1.3, '#d7261e');
  tri(0.62, -1.38, '#ffffff');
  // The hump.
  ctx.beginPath();
  ctx.moveTo(-0.24, -1.47);
  ctx.lineTo(-0.15, -1.47);
  ctx.quadraticCurveTo(0, -1.69, 0.15, -1.47);
  ctx.lineTo(0.24, -1.47);
  ctx.lineTo(0.24, -1.43);
  ctx.lineTo(-0.24, -1.43);
  ctx.closePath();
  ctx.fillStyle = '#16181c';
  ctx.fill();
}

function drawFlag(ctx: CanvasRenderingContext2D, color: string, edge: string, text: string): void {
  ctx.fillStyle = '#eceff3';
  ctx.fillRect(-0.035, -2.6, 0.07, 2.65);
  circle(ctx, 0, -2.62, 0.06, '#ffcf3a');
  ctx.beginPath();
  ctx.moveTo(0.035, -2.55);
  ctx.quadraticCurveTo(0.6, -2.7, 1.2, -2.45);
  ctx.lineTo(1.2, -1.95);
  ctx.quadraticCurveTo(0.6, -2.2, 0.035, -2.0);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 0.04;
  ctx.strokeStyle = edge;
  ctx.stroke();
  ctx.fillStyle = '#3a2a00';
  ctx.font = '700 0.24px Fredoka, Vazirmatn, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 0.62, -2.26);
}

/** The leaderboard's record: a taller pole with a gold crown and a chequered flag. */
function drawLeaderFlag(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#eceff3';
  ctx.fillRect(-0.035, -2.98, 0.07, 3.03);
  ctx.fillStyle = '#c7ced6';
  ctx.fillRect(0.005, -2.98, 0.03, 3.03);
  // The crown.
  ctx.beginPath();
  ctx.moveTo(-0.17, -2.96);
  ctx.lineTo(-0.19, -3.13);
  ctx.lineTo(-0.09, -3.04);
  ctx.lineTo(0, -3.18);
  ctx.lineTo(0.09, -3.04);
  ctx.lineTo(0.19, -3.13);
  ctx.lineTo(0.17, -2.96);
  ctx.closePath();
  ctx.fillStyle = '#ffcf3a';
  ctx.fill();
  ctx.lineWidth = 0.025;
  ctx.strokeStyle = '#a77a00';
  ctx.stroke();
  // The flag, waving: a chequer clipped to its shape.
  const x0 = 0.035;
  const top = -2.9;
  const w = 1.22;
  const h = 0.66;
  const shape = () => {
    ctx.beginPath();
    ctx.moveTo(x0, top);
    ctx.quadraticCurveTo(x0 + w * 0.5, top - 0.16, x0 + w, top + 0.06);
    ctx.lineTo(x0 + w, top + 0.06 + h);
    ctx.quadraticCurveTo(x0 + w * 0.5, top + h - 0.16, x0, top + h);
    ctx.closePath();
  };
  ctx.save();
  shape();
  ctx.clip();
  const cell = 0.165;
  for (let i = 0; i * cell < w; i++) {
    for (let j = -1; j * cell < h + 0.2; j++) {
      const y = top - 0.16 + j * cell + Math.sin((i * cell) / w * Math.PI) * -0.06;
      ctx.fillStyle = (i + j) % 2 === 0 ? '#1d2433' : '#ffffff';
      ctx.fillRect(x0 + i * cell, y, cell + 0.005, cell + 0.005);
    }
  }
  ctx.restore();
  shape();
  ctx.lineWidth = 0.035;
  ctx.strokeStyle = '#1d2433';
  ctx.stroke();
}

function drawGate(ctx: CanvasRenderingContext2D): void {
  for (const x of [-2.4, 2.4]) {
    ctx.fillStyle = '#e9edf2';
    ctx.fillRect(x - 0.08, -3.3, 0.16, 3.35);
    ctx.fillStyle = '#c7ced6';
    ctx.fillRect(x + 0.02, -3.3, 0.06, 3.35);
  }
  // checkered banner
  const bx = -2.4;
  const by = -3.3;
  const bw = 4.8;
  const bh = 0.62;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(bx, by, bw, bh, 0.06);
  ctx.clip();
  const cell = 0.155;
  for (let i = 0; i * cell < bw; i++) {
    for (let j = 0; j * cell < bh; j++) {
      ctx.fillStyle = (i + j) % 2 === 0 ? '#1d2330' : '#ffffff';
      ctx.fillRect(bx + i * cell, by + j * cell, cell, cell);
    }
  }
  ctx.restore();
  ctx.beginPath();
  ctx.roundRect(-1.0, by + 0.07, 2.0, bh - 0.14, 0.08);
  ctx.fillStyle = '#ff4d3d';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 0.34px Fredoka, Vazirmatn, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(t('START'), 0, by + bh / 2 + 0.01);

  // Housing for the three start lights (the lamps themselves are separate sprites).
  ctx.fillStyle = '#3a4150';
  ctx.fillRect(-0.04, by + bh, 0.08, 0.1);
  ctx.beginPath();
  ctx.roundRect(-0.62, by + bh + 0.08, 1.24, 0.42, 0.1);
  ctx.fillStyle = '#1d2330';
  ctx.fill();
  for (const x of [-0.36, 0, 0.36]) circle(ctx, x, by + bh + 0.29, 0.14, '#0c0f16');
}

/** Start light lamp in three states. */
function drawStartLamp(ctx: CanvasRenderingContext2D, core: string, glow: string | null): void {
  if (glow) {
    const g = ctx.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  ctx.beginPath();
  ctx.arc(32, 32, 15, 0, TAU);
  const g2 = ctx.createRadialGradient(28, 27, 2, 32, 32, 15);
  g2.addColorStop(0, '#ffffff');
  g2.addColorStop(0.35, core);
  g2.addColorStop(1, core);
  ctx.fillStyle = glow ? g2 : core;
  ctx.fill();
}

function drawFence(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = '#8a5a32';
  for (const x of [-1.4, -0.45, 0.5, 1.45]) ctx.fillRect(x - 0.07, -1.25, 0.14, 1.3);
  ctx.fillStyle = '#a8703f';
  ctx.fillRect(-1.6, -1.05, 3.2, 0.16);
  ctx.fillRect(-1.6, -0.6, 3.2, 0.16);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
  ctx.fillRect(-1.6, -0.91, 3.2, 0.03);
  ctx.fillRect(-1.6, -0.46, 3.2, 0.03);
}

/** World-space textures: pickups, props and signs. */
export function makeWorldTextures(scene: Phaser.Scene, s: number): void {
  meterTexture(scene, 'coin', 0.8, 0.8, 0.4, 0.4, s, (c) => drawCoin(c, 0.32, false));
  meterTexture(scene, 'coin-big', 1.0, 1.0, 0.5, 0.5, s, (c) => drawCoin(c, 0.42, true));
  meterTexture(scene, 'fuel', 0.7, 0.9, 0.35, 0.45, s, drawFuelCan);
  meterTexture(scene, 'repair', 0.84, 0.72, 0.42, 0.37, s, drawToolbox);

  meterTexture(scene, 'tree', 3.0, 4.0, 1.5, 3.95, s, (c) => {
    trunk(c, 1.9, 0.15, 0.09, '#7b4a2a');
    canopy(
      c,
      [
        [0, -2.6, 0.95],
        [-0.65, -2.1, 0.72],
        [0.68, -2.15, 0.74],
        [-0.28, -3.12, 0.7],
        [0.38, -3.0, 0.66],
      ],
      '#3a8536',
      '#55a943',
      '#7dcb5a',
    );
  });
  meterTexture(scene, 'tree2', 2.6, 4.4, 1.3, 4.35, s, (c) => {
    trunk(c, 2.2, 0.12, 0.07, '#86552f');
    canopy(
      c,
      [
        [0, -3.1, 0.95],
        [-0.45, -2.5, 0.7],
        [0.5, -2.55, 0.68],
        [0.05, -3.7, 0.6],
      ],
      '#5d8f2c',
      '#7fb23a',
      '#a9d65a',
    );
  });
  meterTexture(scene, 'pine', 2.5, 4.4, 1.25, 4.35, s, drawPine);
  meterTexture(scene, 'bush', 2.1, 1.3, 1.05, 1.22, s, (c) => {
    canopy(
      c,
      [
        [-0.5, -0.42, 0.45],
        [0.1, -0.6, 0.55],
        [0.62, -0.4, 0.42],
      ],
      '#3d8a35',
      '#58ad45',
      '#82cf5f',
    );
    for (const [x, y, col] of [
      [-0.55, -0.55, '#ffffff'],
      [0.2, -0.8, '#ff9fb8'],
      [0.62, -0.5, '#ffffff'],
      [-0.1, -0.35, '#ffe066'],
    ] as [number, number, string][]) {
      circle(c, x, y, 0.06, col);
    }
  });
  meterTexture(scene, 'rock', 1.5, 0.8, 0.75, 0.72, s, drawRock);
  meterTexture(scene, 'sign', 1.6, 2.0, 0.8, 1.95, s, drawSign);
  meterTexture(scene, 'bumpsign', 1.1, 2.3, 0.55, 2.22, s, drawBumpSign);
  meterTexture(scene, 'flag-best', 1.4, 2.8, 0.1, 2.74, s, (c) => drawFlag(c, '#ffcc29', '#a77a00', t('BEST')));
  meterTexture(scene, 'flag-leader', 1.5, 3.3, 0.2, 3.24, s, drawLeaderFlag);
  meterTexture(scene, 'gate', 5.2, 3.6, 2.6, 3.42, s, drawGate);
  meterTexture(scene, 'fence', 3.4, 1.4, 1.7, 1.32, s, drawFence);

  // Particle textures. Colours are baked in (rather than tinted at runtime)
  // so they look the same with the WebGL and Canvas renderers.
  const puff = (key: string, rgb: string) =>
    pixelTexture(scene, key, 64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 2, 32, 32, 31);
      g.addColorStop(0, `rgba(${rgb},1)`);
      g.addColorStop(0.55, `rgba(${rgb},0.75)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
  puff('dust', '214,178,122');
  puff('smoke', '168,174,182');
  puff('sand', '240,214,160');
  puff('mud', '96,66,38');
  puff('cloudpuff', '255,255,255');
  pixelTexture(scene, 'light-off', 64, 64, (c) => drawStartLamp(c, '#2a2f3a', null));
  pixelTexture(scene, 'light-red', 64, 64, (c) => drawStartLamp(c, '#ff3b30', 'rgba(255, 70, 50, 0.7)'));
  pixelTexture(scene, 'light-green', 64, 64, (c) => drawStartLamp(c, '#3ddc5a', 'rgba(70, 255, 110, 0.75)'));
  pixelTexture(scene, 'spark', 24, 24, (c) => {
    const g = c.createRadialGradient(12, 12, 0, 12, 12, 11);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#fff1a0');
    g.addColorStop(1, 'rgba(255,190,60,0)');
    c.fillStyle = g;
    c.fillRect(0, 0, 24, 24);
  });
  // Fireworks for a beaten record, one texture per colour.
  for (const [key, core] of [
    ['fw-gold', '255,214,74'],
    ['fw-red', '255,90,90'],
    ['fw-green', '110,255,140'],
    ['fw-blue', '110,190,255'],
    ['fw-pink', '255,120,220'],
  ] as const) {
    pixelTexture(scene, key, 24, 24, (c) => {
      const g = c.createRadialGradient(12, 12, 0, 12, 12, 11);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, `rgba(${core},1)`);
      g.addColorStop(1, `rgba(${core},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, 24, 24);
    });
  }
  pixelTexture(scene, 'twinkle', 48, 48, (c) => {
    c.translate(24, 24);
    starPath(c, 4, 22, 5);
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 22);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(1, '#ffd34d');
    c.fillStyle = g;
    c.fill();
  });
  const glow = (key: string, rgb: string) =>
    pixelTexture(scene, key, 128, 128, (c) => {
      const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${rgb},0.9)`);
      g.addColorStop(0.4, `rgba(${rgb},0.35)`);
      g.addColorStop(1, `rgba(${rgb},0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, 128, 128);
    });
  glow('glow', '255,244,180');
  glow('glow-blue', '170,215,255');
}

/**
 * A snowy copy of a world texture, saved as `${key}-snow`: snow lies along every edge that faces up (the tops of a
 * pine's tiers, a canopy, a roof, a rock), `depth` meters deep, with frost fading out below it and a cold tint over
 * the rest. Works on any prop, so nothing is drawn twice.
 */
export function snowify(scene: Phaser.Scene, key: string, depth: number, texScale: number): string {
  const out = `${key}-snow`;
  if (!scene.textures.exists(key)) return key;
  const src = scene.textures.get(key).getSourceImage() as HTMLCanvasElement;
  const w = src.width;
  const h = src.height;
  if (scene.textures.exists(out)) {
    // Made before, at this size: the level is driven again.
    const made = scene.textures.get(out).getSourceImage();
    if (made.width === w && made.height === h) return out;
    scene.textures.remove(out);
  }
  const tex = scene.textures.createCanvas(out, w, h);
  if (!tex) return key;
  const ctx = tex.context;
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const solid = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) solid[i] = d[i * 4 + 3] > 150 ? 1 : 0;
  const alpha = (i: number) => d[i * 4 + 3];
  const px = depth * PPM * texScale;
  const mix = (i: number, r: number, g: number, b: number, t: number) => {
    d[i * 4] += (r - d[i * 4]) * t;
    d[i * 4 + 1] += (g - d[i * 4 + 1]) * t;
    d[i * 4 + 2] += (b - d[i * 4 + 2]) * t;
  };
  // How far each pixel is below an edge that faces up: first straight down its column. An edge counts where it's
  // clear a few pixels straight up, so the soft sides of a trunk or a wall don't catch snow...
  const far = 1e6;
  const lift = Math.max(3, Math.round(2.4 * texScale));
  const down = new Float32Array(w * h).fill(far);
  for (let x = 0; x < w; x++) {
    let since = far;
    for (let y = 0; y < h; y++) {
      const i = y * w + x;
      if (!solid[i]) since = far;
      else if (y < lift || alpha(i - lift * w) < 60) since = 0;
      else if (since < far) since++;
      down[i] = since;
    }
  }
  // ...then across: on a steep roof or branch the snow is as thick as on a flat one, measured across the slope.
  const reach = Math.ceil(px * 1.3);
  const dist = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      let m = down[i];
      if (m === far) {
        dist[i] = far;
        continue;
      }
      for (let k = 1; k <= reach && k < m; k++) {
        if (x - k >= 0 && down[i - k] + k < m) m = down[i - k] + k;
        if (x + k < w && down[i + k] + k < m) m = down[i + k] + k;
      }
      dist[i] = m;
    }
  }
  for (let x = 0; x < w; x++) {
    // A little deeper here and there, so the snow line isn't ruler-straight.
    const u = x / texScale;
    const deep = Math.max(2, px * (0.8 + 0.2 * Math.sin(u * 0.24) + 0.12 * Math.sin(u * 0.89 + 1)));
    for (let y = 0; y < h; y++) {
      const i = y * w + x;
      const since = dist[i];
      if (since === far) continue;
      if (since < deep * 0.72) mix(i, 250, 252, 255, 1);
      else if (since < deep) mix(i, 214, 226, 238, 1); // the bluish underside of the snow
      else if (since < deep * 1.6) mix(i, 232, 240, 248, 0.3); // frost
      else mix(i, 222, 232, 242, 0.12);
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  ORIGINS[out] = ORIGINS[key];
  return out;
}
