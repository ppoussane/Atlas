import Phaser from 'phaser';
import { mulberry32 } from '../world/rng';
import { meterTexture } from './textures';

// Scenery for the Iranian levels: plane trees (chenar), cypresses, orange trees, Judas trees (arghavan) in bloom,
// roses, flowering bushes and flower beds, Tehran apartment blocks and Gilan houses. Drawn in meters with (0, 0)
// where the prop stands on the ground.

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

export const IRAN_PROP_INFO: Record<string, { sink: number; steep?: boolean; scale?: [number, number] }> = {
  chenar: { sink: 0.22, scale: [0.85, 1.2] },
  cypress: { sink: 0.2, scale: [0.8, 1.25] },
  orangetree: { sink: 0.2, scale: [0.85, 1.15] },
  rosebush: { sink: 0.14, steep: true, scale: [0.85, 1.2] },
  arghavan: { sink: 0.22, scale: [0.85, 1.15] },
  arghavan2: { sink: 0.2, scale: [0.85, 1.15] },
  bloombush: { sink: 0.14, steep: true, scale: [0.85, 1.25] },
  flowerbed: { sink: 0.12, scale: [0.9, 1.15] },
  tbuilding: { sink: 0.3, scale: [0.85, 1.0] },
  gilanhouse: { sink: 0.3, scale: [0.9, 1.1] },
};

/** Props that keep their orientation (never mirrored). */
export const IRAN_FIXED_PROPS = ['tbuilding', 'gilanhouse'];

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

function blobs(ctx: Ctx, list: [number, number, number][], dark: string, mid: string, light: string): void {
  for (const [x, y, r] of list) disc(ctx, x, y, r, dark);
  for (const [x, y, r] of list) disc(ctx, x - r * 0.08, y - r * 0.12, r * 0.86, mid);
  for (const [x, y, r] of list) disc(ctx, x - r * 0.3, y - r * 0.35, r * 0.36, light);
}

/** Oriental plane tree: a pale, patchy trunk that forks, under a wide dome of leaves. */
function drawChenar(ctx: Ctx): void {
  const bark = ctx.createLinearGradient(-0.25, 0, 0.25, 0);
  bark.addColorStop(0, '#b9b3a3');
  bark.addColorStop(0.5, '#e6e0d0');
  bark.addColorStop(1, '#a59e8d');
  ctx.fillStyle = bark;
  ctx.beginPath();
  ctx.moveTo(-0.28, 0.05);
  ctx.quadraticCurveTo(-0.16, -1.2, -0.2, -2.6);
  ctx.lineTo(-0.75, -3.6);
  ctx.lineTo(-0.6, -3.7);
  ctx.lineTo(-0.02, -2.95);
  ctx.lineTo(0.55, -3.8);
  ctx.lineTo(0.7, -3.7);
  ctx.lineTo(0.18, -2.6);
  ctx.quadraticCurveTo(0.14, -1.2, 0.28, 0.05);
  ctx.closePath();
  ctx.fill();
  // Patches where the bark peels
  const rand = mulberry32(7);
  for (let i = 0; i < 14; i++) {
    const y = -0.2 - rand() * 2.6;
    const x = (rand() - 0.5) * 0.24;
    ctx.fillStyle = rand() < 0.5 ? 'rgba(140, 150, 110, 0.55)' : 'rgba(250, 248, 238, 0.7)';
    ctx.beginPath();
    ctx.ellipse(x, y, 0.06 + rand() * 0.05, 0.09 + rand() * 0.08, 0, 0, TAU);
    ctx.fill();
  }
  blobs(
    ctx,
    [
      [0, -4.6, 1.45],
      [-1.35, -4.0, 1.1],
      [1.4, -4.05, 1.12],
      [-0.8, -5.2, 1.0],
      [0.85, -5.25, 0.98],
      [-2.2, -3.6, 0.7],
      [2.25, -3.65, 0.7],
      [0.05, -5.75, 0.8],
    ],
    '#3f7f33',
    '#5aa042',
    '#86c95e',
  );
}

/** Cypress: tall, narrow and dark, like a green flame. */
function drawCypress(ctx: Ctx): void {
  ctx.fillStyle = '#5e4128';
  ctx.fillRect(-0.08, -0.5, 0.16, 0.56);
  const outline = new Path2D('M 0 -6.1 Q 0.62 -4.2 0.6 -1.6 Q 0.55 -0.5 0 -0.35 Q -0.55 -0.5 -0.6 -1.6 Q -0.62 -4.2 0 -6.1 Z');
  const g = ctx.createLinearGradient(-0.6, 0, 0.6, 0);
  g.addColorStop(0, '#2f6b39');
  g.addColorStop(0.45, '#3f8448');
  g.addColorStop(1, '#22532c');
  ctx.fillStyle = g;
  ctx.fill(outline);
  ctx.save();
  ctx.clip(outline);
  ctx.strokeStyle = 'rgba(15, 50, 25, 0.35)';
  ctx.lineWidth = 0.05;
  for (let y = -5.6; y < -0.4; y += 0.38) {
    ctx.beginPath();
    ctx.moveTo(-0.7, y + 0.25);
    ctx.quadraticCurveTo(0, y - 0.08, 0.7, y + 0.25);
    ctx.stroke();
  }
  ctx.restore();
}

/** Orange tree: a round crown dotted with oranges. */
function drawOrangeTree(ctx: Ctx): void {
  ctx.fillStyle = '#6f4a2a';
  ctx.beginPath();
  ctx.moveTo(-0.13, 0.05);
  ctx.lineTo(-0.08, -1.2);
  ctx.lineTo(0.08, -1.2);
  ctx.lineTo(0.13, 0.05);
  ctx.closePath();
  ctx.fill();
  blobs(
    ctx,
    [
      [0, -2.05, 1.0],
      [-0.75, -1.65, 0.68],
      [0.78, -1.7, 0.66],
      [0.0, -2.75, 0.62],
    ],
    '#2f7a34',
    '#43963f',
    '#6cbc55',
  );
  const rand = mulberry32(11);
  for (let i = 0; i < 16; i++) {
    const a = rand() * TAU;
    const r = Math.sqrt(rand()) * 1.15;
    const x = Math.cos(a) * r;
    const y = -2.0 + Math.sin(a) * r * 0.75;
    disc(ctx, x, y, 0.1, '#ff9a1f');
    disc(ctx, x - 0.03, y - 0.03, 0.035, '#ffd27a');
  }
}

/** A rose bush with red and pink blooms. */
function drawRoseBush(ctx: Ctx): void {
  blobs(
    ctx,
    [
      [-0.38, -0.36, 0.36],
      [0.12, -0.52, 0.44],
      [0.5, -0.34, 0.32],
    ],
    '#2f7a34',
    '#43963f',
    '#69b554',
  );
  const rand = mulberry32(5);
  const colors = ['#e8325a', '#ff5c7d', '#ff8fb1', '#c2183f'];
  for (let i = 0; i < 11; i++) {
    const x = -0.6 + rand() * 1.25;
    const y = -0.25 - rand() * 0.6;
    const c = colors[Math.floor(rand() * colors.length)];
    disc(ctx, x, y, 0.085, c);
    disc(ctx, x - 0.02, y - 0.02, 0.035, 'rgba(255, 255, 255, 0.5)');
  }
}

/**
 * A Judas tree (arghavan) in full bloom: dark stems leaning apart under a dome of magenta-purple blossom, which
 * comes out before the leaves. `spread` is the crown's half width, `height` the tree's height (meters).
 */
function drawJudasTree(ctx: Ctx, seed: number, spread: number, height: number): void {
  const rand = mulberry32(seed);
  const crownY = -height * 0.7;
  // Stems: two or three dark, slightly crooked trunks forking up into the crown.
  const stems: [number, number, number][] = [
    [-0.08, -spread * 0.42, 0.11],
    [0.09, spread * 0.38, 0.1],
    [0, spread * 0.05, 0.09],
  ];
  for (const [base, top, wTop] of stems) {
    const ty = crownY + height * 0.08;
    const mx = base + (top - base) * 0.35 + (rand() - 0.5) * 0.25;
    ctx.beginPath();
    ctx.moveTo(base - 0.14, 0.05);
    ctx.quadraticCurveTo(mx - 0.1, (ty + 0.05) / 2, top - wTop, ty);
    ctx.lineTo(top + wTop, ty);
    ctx.quadraticCurveTo(mx + 0.12, (ty + 0.05) / 2, base + 0.14, 0.05);
    ctx.closePath();
    ctx.fillStyle = '#4b3a36';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(base - 0.1, 0.05);
    ctx.quadraticCurveTo(mx - 0.07, (ty + 0.05) / 2, top - wTop * 0.6, ty);
    ctx.lineTo(top - wTop * 0.1, ty);
    ctx.quadraticCurveTo(mx - 0.01, (ty + 0.05) / 2, base - 0.02, 0.05);
    ctx.closePath();
    ctx.fillStyle = '#6a5650';
    ctx.fill();
  }
  // The crown: clumps of blossom in a broad dome, darker underneath and lighter on top.
  const clumps: [number, number, number][] = [];
  for (let i = 0; i < 30; i++) {
    const a = rand() * Math.PI;
    const d = Math.sqrt(rand());
    const x = Math.cos(a) * spread * d * 0.92;
    const y = crownY - Math.sin(a) * height * 0.24 * d + height * 0.05;
    clumps.push([x, y, 0.3 + rand() * 0.28]);
  }
  clumps.sort((p, q) => q[1] - p[1]);
  for (const [x, y, r] of clumps) disc(ctx, x + 0.05, y + 0.07, r, '#6e2862');
  for (const [x, y, r] of clumps) disc(ctx, x, y, r * 0.92, '#9c3d8a');
  for (const [x, y, r] of clumps) disc(ctx, x - r * 0.15, y - r * 0.2, r * 0.6, '#bf58a6');
  for (const [x, y, r] of clumps) if (y < crownY) disc(ctx, x - r * 0.3, y - r * 0.38, r * 0.28, '#df86c6');
  // Single flowers dotted over it.
  for (let i = 0; i < 140; i++) {
    const a = rand() * Math.PI;
    const d = Math.sqrt(rand());
    const x = Math.cos(a) * spread * d;
    const y = crownY - Math.sin(a) * height * 0.28 * d + height * 0.06;
    disc(ctx, x, y, 0.035 + rand() * 0.03, rand() < 0.7 ? '#f0b3dd' : '#fbe1f2');
  }
}

/** A bush covered in small purple, pink and white flowers. */
function drawBloomBush(ctx: Ctx): void {
  blobs(
    ctx,
    [
      [-0.42, -0.34, 0.34],
      [0.08, -0.5, 0.42],
      [0.5, -0.32, 0.3],
    ],
    '#2f7a34',
    '#43963f',
    '#69b554',
  );
  const rand = mulberry32(9);
  const colors = ['#b1449b', '#d873b8', '#ffffff', '#9c6ad6', '#e9a2d4'];
  for (let i = 0; i < 26; i++) {
    const x = -0.68 + rand() * 1.32;
    const y = -0.18 - rand() * 0.72 * (1 - Math.abs(x) * 0.5);
    disc(ctx, x, y, 0.055 + rand() * 0.03, colors[Math.floor(rand() * colors.length)]);
  }
}

/** A flower bed edged with stone, packed with colours. */
function drawFlowerBed(ctx: Ctx): void {
  ctx.fillStyle = '#6b4a2c';
  ctx.beginPath();
  ctx.ellipse(0, -0.14, 1.15, 0.22, 0, Math.PI, 0);
  ctx.fill();
  const rand = mulberry32(3);
  const colors = ['#e8325a', '#ffd23f', '#ffffff', '#a77bff', '#ff6b3d', '#ff8fb1'];
  for (let i = 0; i < 34; i++) {
    const x = -1.0 + rand() * 2.0;
    const y = -0.2 - rand() * 0.28 * (1 - Math.abs(x) * 0.6);
    ctx.strokeStyle = '#3e8a3a';
    ctx.lineWidth = 0.03;
    ctx.beginPath();
    ctx.moveTo(x, -0.1);
    ctx.lineTo(x, y);
    ctx.stroke();
    disc(ctx, x, y, 0.07, colors[Math.floor(rand() * colors.length)]);
  }
  ctx.fillStyle = '#cfc6b4';
  ctx.beginPath();
  ctx.roundRect(-1.2, -0.16, 2.4, 0.18, 0.06);
  ctx.fill();
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  for (let x = -1.0; x < 1.2; x += 0.4) ctx.fillRect(x, -0.16, 0.025, 0.18);
}

/** A Tehran apartment block: brick and stone front, balconies, an air cooler and a water tank on the roof. */
function drawTehranBuilding(ctx: Ctx): void {
  const w = 4.4;
  const h = 7.2;
  const x0 = -w / 2;
  const g = ctx.createLinearGradient(0, -h, 0, 0);
  g.addColorStop(0, '#e3cfae');
  g.addColorStop(1, '#c9b08a');
  ctx.fillStyle = g;
  ctx.fillRect(x0, -h, w, h + 0.05);
  // Stone frame down the middle and the ground floor
  ctx.fillStyle = '#efe6d6';
  ctx.fillRect(-0.45, -h, 0.9, h);
  ctx.fillRect(x0, -1.2, w, 1.2);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.12)';
  ctx.fillRect(w / 2 - 0.3, -h, 0.3, h);
  // Floors: windows with balconies
  for (let f = 0; f < 4; f++) {
    const y = -1.6 - f * 1.42;
    for (const cx of [-1.45, 1.45]) {
      ctx.fillStyle = '#6f8ba3';
      ctx.fillRect(cx - 0.55, y - 0.95, 1.1, 0.8);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillRect(cx - 0.5, y - 0.9, 0.25, 0.7);
      // Balcony rail
      ctx.fillStyle = '#4a4f57';
      ctx.fillRect(cx - 0.7, y - 0.18, 1.4, 0.07);
      for (let k = 0; k <= 7; k++) ctx.fillRect(cx - 0.7 + k * 0.2, y - 0.18, 0.035, 0.4);
      ctx.fillRect(cx - 0.7, y + 0.18, 1.4, 0.06);
    }
    ctx.fillStyle = '#7f98ad';
    ctx.fillRect(-0.22, y - 0.95, 0.44, 0.7);
  }
  // Ground floor: a shop front and the door
  ctx.fillStyle = '#4f6f87';
  ctx.fillRect(x0 + 0.3, -1.0, 1.5, 0.95);
  ctx.fillStyle = '#d0584a';
  ctx.fillRect(x0 + 0.2, -1.15, 1.7, 0.18);
  ctx.fillStyle = '#5c4632';
  ctx.fillRect(0.6, -0.95, 0.7, 0.95);
  // Roof: parapet, evaporative cooler, water tank
  ctx.fillStyle = '#b39b78';
  ctx.fillRect(x0 - 0.05, -h - 0.15, w + 0.1, 0.18);
  ctx.fillStyle = '#c7ccd2';
  ctx.fillRect(-1.6, -h - 0.85, 0.9, 0.7);
  ctx.fillStyle = '#9aa2ab';
  for (let k = 0; k < 4; k++) ctx.fillRect(-1.52, -h - 0.78 + k * 0.15, 0.74, 0.05);
  ctx.fillStyle = '#e9edf0';
  ctx.beginPath();
  ctx.roundRect(0.6, -h - 1.2, 1.0, 1.0, 0.2);
  ctx.fill();
  ctx.fillStyle = '#5e6670';
  ctx.fillRect(0.7, -h - 0.2, 0.06, 0.1);
  ctx.fillRect(1.44, -h - 0.2, 0.06, 0.1);
}

/** A Gilan house: whitewashed walls on a stone base, a wooden balcony, and a steep hipped roof of clay tiles. */
function drawGilanHouse(ctx: Ctx): void {
  const w = 3.8;
  const wall = 2.6;
  ctx.fillStyle = '#9b8f80';
  ctx.fillRect(-w / 2 - 0.1, -0.5, w + 0.2, 0.55);
  ctx.fillStyle = '#f3efe6';
  ctx.fillRect(-w / 2, -wall, w, wall - 0.5);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
  ctx.fillRect(w / 2 - 0.5, -wall, 0.5, wall - 0.5);
  // Wooden balcony (talar) with posts
  ctx.fillStyle = '#8a5a35';
  ctx.fillRect(-w / 2 - 0.1, -1.55, w + 0.2, 0.12);
  for (let i = 0; i <= 6; i++) ctx.fillRect(-w / 2 + (i * w) / 6 - 0.04, -2.55, 0.08, 1.0);
  for (let i = 0; i < 12; i++) ctx.fillRect(-w / 2 + (i * w) / 12, -1.55, 0.03, -0.42);
  ctx.fillRect(-w / 2 - 0.1, -1.97, w + 0.2, 0.06);
  // Windows and door
  ctx.fillStyle = '#58707f';
  ctx.fillRect(-1.3, -2.45, 0.6, 0.5);
  ctx.fillRect(0.7, -2.45, 0.6, 0.5);
  ctx.fillStyle = '#6b4428';
  ctx.fillRect(-0.35, -1.35, 0.7, 0.85);
  ctx.fillStyle = '#58707f';
  ctx.fillRect(-1.45, -1.25, 0.55, 0.5);
  ctx.fillRect(0.9, -1.25, 0.55, 0.5);
  // Roof
  const eave = 0.55;
  const peak = 1.9;
  const roof = new Path2D(`M ${-w / 2 - eave} ${-wall} L ${-0.6} ${-wall - peak} L ${0.6} ${-wall - peak} L ${w / 2 + eave} ${-wall} Z`);
  const g = ctx.createLinearGradient(0, -wall - peak, 0, -wall);
  g.addColorStop(0, '#d0733f');
  g.addColorStop(1, '#a8522a');
  ctx.fillStyle = g;
  ctx.fill(roof);
  ctx.save();
  ctx.clip(roof);
  ctx.strokeStyle = 'rgba(90, 35, 15, 0.45)';
  ctx.lineWidth = 0.05;
  for (let k = 1; k < 7; k++) {
    const y = -wall - (peak * k) / 7;
    ctx.beginPath();
    ctx.moveTo(-w, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = 'rgba(60, 25, 10, 0.5)';
  ctx.fillRect(-w / 2 - eave, -wall, w + eave * 2, 0.08);
}

export function makeIranPropTextures(scene: Phaser.Scene, s: number): void {
  meterTexture(scene, 'chenar', 5.4, 7.0, 2.7, 6.9, s, drawChenar);
  meterTexture(scene, 'cypress', 1.4, 6.3, 0.7, 6.2, s, drawCypress);
  meterTexture(scene, 'orangetree', 3.2, 3.6, 1.6, 3.5, s, drawOrangeTree);
  meterTexture(scene, 'rosebush', 1.8, 1.1, 0.9, 1.02, s, drawRoseBush);
  meterTexture(scene, 'arghavan', 5.2, 5.6, 2.6, 5.5, s, (c) => drawJudasTree(c, 71, 2.2, 4.6));
  meterTexture(scene, 'arghavan2', 4.0, 4.6, 2.0, 4.5, s, (c) => drawJudasTree(c, 113, 1.6, 3.8));
  meterTexture(scene, 'bloombush', 1.8, 1.1, 0.9, 1.02, s, drawBloomBush);
  meterTexture(scene, 'flowerbed', 2.6, 0.8, 1.3, 0.72, s, drawFlowerBed);
  meterTexture(scene, 'tbuilding', 4.8, 8.8, 2.4, 8.5, s, drawTehranBuilding);
  meterTexture(scene, 'gilanhouse', 5.2, 5.2, 2.6, 5.1, s, drawGilanHouse);
}
