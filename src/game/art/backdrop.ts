import Phaser from 'phaser';
import { mulberry32 } from '../world/rng';
import { drawLandmark, landmarkWidth } from './landmarks';
import { pixelTexture, type Draw } from './textures';
import type { BackdropLayer, Theme } from './theme';

// The sky, sun or moon, clouds and far scenery. Drawn by a separate, unzoomed
// camera in screen pixels, scrolled with parallax as the world camera moves.

const TAU = Math.PI * 2;
const hex = (c: string) => parseInt(c.slice(1), 16);

interface LiveLayer {
  spec: BackdropLayer;
  tile: Phaser.GameObjects.TileSprite;
  fill: Phaser.GameObjects.Rectangle | null;
  /** The same layer under snow, faded in on top as the snow settles (levels with snow). */
  snowTile: Phaser.GameObjects.TileSprite | null;
  snowFill: Phaser.GameObjects.Rectangle | null;
  baseY: number;
}

/** A hill or mountain layer as it looks under snow: white slopes, dark green trees, white roofs. */
function snowyLayer(spec: BackdropLayer): BackdropLayer | null {
  if (spec.kind !== 'mountains' && spec.kind !== 'hills') return null;
  const far = spec.kind === 'mountains';
  return {
    ...spec,
    top: far ? '#eef3f8' : '#f6f9fc',
    bottom: far ? '#c9d5e1' : '#d9e3ec',
    snow: false,
    trees: spec.trees ? '#47634f' : undefined,
    houses: spec.houses ? '#eef2f6' : undefined,
    flowers: undefined,
  };
}

interface Cloud {
  img: Phaser.GameObjects.Image;
  x: number;
  y: number;
  speed: number;
  par: number;
}

/** A tileable ridge line: heights 0..1 for every pixel column. */
function ridge(spec: BackdropLayer, tw: number): Float32Array {
  const rand = mulberry32(spec.seed);
  const out = new Float32Array(tw);
  const sharp = spec.kind === 'mountains';
  const ks = sharp ? [2, 3, 5, 7, 11, 17] : [1, 2, 3, 5, 8];
  const amps = sharp ? [0.34, 0.24, 0.16, 0.1, 0.06, 0.03] : [0.3, 0.22, 0.12, 0.06, 0.03];
  const phases = ks.map(() => rand() * TAU);
  let min = Infinity;
  let max = -Infinity;
  for (let x = 0; x < tw; x++) {
    let v = 0;
    for (let i = 0; i < ks.length; i++) {
      const t = (Math.PI * ks[i] * x) / tw + phases[i];
      v += sharp ? amps[i] * (1 - Math.abs(Math.sin(t))) : amps[i] * Math.sin(t * 2);
    }
    out[x] = v;
    min = Math.min(min, v);
    max = Math.max(max, v);
  }
  const lo = sharp ? 0.12 : spec.kind === 'hills' ? 0.32 : 0.45;
  const hi = sharp ? 0.97 : spec.kind === 'hills' ? 0.9 : 0.8;
  for (let x = 0; x < tw; x++) out[x] = lo + ((out[x] - min) / (max - min)) * (hi - lo);
  return out;
}

function gradient(ctx: CanvasRenderingContext2D, h: number, top: string, bottom: string): CanvasGradient {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  return g;
}

/** Repeats a drawing at x, x - tw and x + tw so the texture tiles seamlessly. */
function wrapped(tw: number, x: number, size: number, draw: (x: number) => void): void {
  for (const dx of [0, -tw, tw]) {
    const cx = x + dx;
    if (cx > -size && cx < tw + size) draw(cx);
  }
}

function fillRidge(ctx: CanvasRenderingContext2D, hs: Float32Array, tw: number, h: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= tw; x += 2) ctx.lineTo(x, h - hs[x % tw] * h);
  ctx.lineTo(tw, h);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function drawRidgeLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const hs = ridge(spec, tw);
  const yAt = (x: number) => h - hs[((Math.round(x) % tw) + tw) % tw] * h;
  fillRidge(ctx, hs, tw, h, gradient(ctx, h, spec.top, spec.bottom));

  if (spec.snow) {
    const line = 0.7;
    const over = (i: number) => Math.max(0, hs[i % tw] - line);
    // The lower edge ripples, in whole waves around the tile.
    const wave = (TAU * Math.round((tw * 0.09) / TAU)) / tw;
    ctx.fillStyle = 'rgba(250, 253, 255, 0.95)';
    // Once around from a gap between two caps: one that lies across the tile's edge is a single shape, drawn at both ends.
    let x = 0;
    while (x < tw && over(x) > 0) x++;
    const end = x + tw;
    while (x < end) {
      if (over(x) === 0) {
        x++;
        continue;
      }
      const start = x;
      while (x < end && over(x) > 0) x++;
      for (const dx of x > tw ? [0, -tw] : [0]) {
        ctx.beginPath();
        for (let i = start; i <= x; i++) ctx.lineTo(i + dx, yAt(i));
        for (let i = x; i >= start; i--) ctx.lineTo(i + dx, yAt(i) + over(i) * h * 0.6 * (0.75 + 0.25 * Math.sin(i * wave)));
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  if (spec.flowers) {
    // Slopes covered in flowers: a speckle of colour, thicker towards the bottom of the layer.
    const rand = mulberry32(spec.seed * 13 + 5);
    const n = Math.round((tw * h) / 55);
    for (let i = 0; i < n; i++) {
      const x = rand() * tw;
      const top = yAt(x) + 3;
      const y = top + Math.sqrt(rand()) * (h - top);
      const r = Math.max(0.8, h * (0.004 + rand() * 0.006) * (0.6 + (0.6 * y) / h));
      ctx.fillStyle = spec.flowers[Math.floor(rand() * spec.flowers.length)];
      wrapped(tw, x, r * 2, (cx) => {
        ctx.beginPath();
        ctx.arc(cx, y, r, 0, TAU);
        ctx.fill();
      });
    }
  }

  if (spec.cypress) {
    // Rows of tall, thin cypresses, as in a Persian garden.
    const rand = mulberry32(spec.seed * 5 + 1);
    ctx.fillStyle = spec.cypress;
    for (let x = 6; x < tw; x += 6 + rand() * 16) {
      if (rand() < 0.25) {
        x += 30 + rand() * 40;
        continue;
      }
      const ch = h * (0.16 + rand() * 0.12);
      const cw = ch * 0.2;
      wrapped(tw, x, cw * 2, (cx) => {
        const cy = yAt(x) + ch * 0.12;
        ctx.beginPath();
        ctx.moveTo(cx, cy - ch);
        ctx.quadraticCurveTo(cx + cw, cy - ch * 0.55, cx + cw * 0.5, cy);
        ctx.lineTo(cx - cw * 0.5, cy);
        ctx.quadraticCurveTo(cx - cw, cy - ch * 0.55, cx, cy - ch);
        ctx.fill();
      });
    }
  }

  if (spec.houses) {
    // Little houses with tiled roofs scattered on the slopes.
    const rand = mulberry32(spec.seed * 11 + 7);
    for (let x = 40; x < tw; x += 60 + rand() * 140) {
      const hw = h * (0.05 + rand() * 0.03);
      const hh = hw * 0.75;
      wrapped(tw, x, hw * 2, (cx) => {
        const cy = yAt(x) + hh * 0.35;
        ctx.fillStyle = '#efe7d8';
        ctx.fillRect(cx - hw / 2, cy - hh, hw, hh);
        ctx.fillStyle = 'rgba(90, 60, 40, 0.55)';
        ctx.fillRect(cx - hw * 0.2, cy - hh * 0.65, hw * 0.16, hh * 0.3);
        ctx.fillStyle = spec.houses ?? '#c4633a';
        ctx.beginPath();
        ctx.moveTo(cx - hw * 0.68, cy - hh);
        ctx.lineTo(cx - hw * 0.25, cy - hh * 1.75);
        ctx.lineTo(cx + hw * 0.25, cy - hh * 1.75);
        ctx.lineTo(cx + hw * 0.68, cy - hh);
        ctx.closePath();
        ctx.fill();
      });
    }
  }

  if (spec.trees || spec.palms) {
    const rand = mulberry32(spec.seed * 7 + 3);
    ctx.fillStyle = spec.trees ?? spec.palms ?? '#000';
    ctx.strokeStyle = spec.palms ?? '#000';
    for (let x = 0; x < tw; x += 10 + rand() * 22) {
      if (rand() < (spec.palms ? 0.6 : 0.35)) continue;
      const r = h * (spec.palms ? 0.05 : 0.025 + rand() * 0.03);
      wrapped(tw, x, r * 3, (cx) => {
        const cy = yAt(x) + r * 0.6;
        if (spec.palms) {
          ctx.lineWidth = Math.max(1, r * 0.12);
          ctx.beginPath();
          ctx.moveTo(cx, cy);
          ctx.quadraticCurveTo(cx + r * 0.1, cy - r * 0.8, cx + r * 0.25, cy - r * 1.6);
          ctx.stroke();
          for (const a of [-2.7, -2.2, -1.6, -1.0, -0.4]) {
            ctx.beginPath();
            ctx.moveTo(cx + r * 0.25, cy - r * 1.6);
            ctx.quadraticCurveTo(
              cx + r * 0.25 + Math.cos(a) * r * 0.6,
              cy - r * 1.6 + Math.sin(a) * r * 0.6,
              cx + r * 0.25 + Math.cos(a) * r,
              cy - r * 1.6 + Math.sin(a) * r * 0.4 + r * 0.3,
            );
            ctx.stroke();
          }
        } else {
          ctx.beginPath();
          ctx.arc(cx, cy - r * 0.8, r, 0, TAU);
          ctx.fill();
          ctx.fillRect(cx - r * 0.15, cy - r * 0.2, r * 0.3, r * 1.2);
        }
      });
    }
  }
}

function drawCityLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const rand = mulberry32(spec.seed);
  const roofs = spec.roofs ?? ['flat'];
  const windows = spec.windows ?? [];
  const chance = spec.windowChance ?? 0.2;
  const fill = gradient(ctx, h, spec.top, spec.bottom);
  const buildings: { x: number; w: number; top: number; roof: string; neon: boolean; seed: number }[] = [];
  for (let x = -20; x < tw; ) {
    const w = h * (0.1 + rand() * 0.16);
    const tall = rand() < 0.12;
    const top = h * (tall ? 0.02 + rand() * 0.12 : 0.18 + rand() * 0.55);
    buildings.push({ x, w, top, roof: roofs[Math.floor(rand() * roofs.length)], neon: rand() < 0.3, seed: Math.floor(rand() * 1e9) });
    x += w + h * (rand() < 0.3 ? 0.02 : 0);
  }
  for (const b of buildings) {
    wrapped(tw, b.x, b.w + 40, (bx) => {
      const wr = mulberry32(b.seed); // same windows on both sides of the seam
      const unit = b.w / 6;
      ctx.fillStyle = fill;
      if (b.roof === 'stepped') {
        ctx.fillRect(bx, b.top + unit * 2, b.w, h);
        ctx.fillRect(bx + unit, b.top + unit, b.w - unit * 2, h);
        ctx.fillRect(bx + unit * 2, b.top, b.w - unit * 4, h);
      } else {
        ctx.fillRect(bx, b.top, b.w, h);
      }
      if (b.roof === 'antenna') ctx.fillRect(bx + b.w * 0.45, b.top - unit * 2.5, Math.max(1, unit * 0.25), unit * 2.5);
      if (b.roof === 'spire') {
        ctx.beginPath();
        ctx.moveTo(bx + b.w * 0.3, b.top);
        ctx.lineTo(bx + b.w * 0.5, b.top - unit * 5);
        ctx.lineTo(bx + b.w * 0.7, b.top);
        ctx.closePath();
        ctx.fill();
      }
      if (b.roof === 'dome') {
        ctx.beginPath();
        ctx.arc(bx + b.w / 2, b.top, b.w * 0.3, Math.PI, 0);
        ctx.fill();
      }
      // Windows
      if (windows.length > 0) {
        const ww = Math.max(1, unit * 0.45);
        const wh = Math.max(1, unit * 0.6);
        for (let y = b.top + unit * (b.roof === 'stepped' ? 2.6 : 0.8); y < h - wh; y += unit * 1.1) {
          for (let x = bx + unit * 0.5; x < bx + b.w - unit * 0.5; x += unit) {
            if (wr() > chance) continue;
            ctx.fillStyle = windows[Math.floor(wr() * windows.length)];
            ctx.fillRect(x, y, ww, wh);
          }
        }
      }
      if (spec.accent && b.neon) {
        ctx.fillStyle = spec.accent;
        ctx.fillRect(bx + b.w * 0.1, b.top + unit * 1.5, Math.max(2, unit * 0.5), unit * 4);
      }
    });
  }
}

function drawCanopyLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const hs = ridge({ ...spec, kind: 'hills' }, tw);
  const fill = gradient(ctx, h, spec.top, spec.bottom);
  fillRidge(ctx, hs, tw, h, fill);
  const rand = mulberry32(spec.seed + 5);
  for (let x = 0; x < tw; x += h * 0.04 + rand() * h * 0.05) {
    const r = h * (0.07 + rand() * 0.07);
    wrapped(tw, x, r, (cx) => {
      const cy = h - hs[Math.round(x) % tw] * h + r * 0.4;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx - r * 0.3, cy - r * 0.35, r * 0.45, 0, TAU);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
      ctx.fill();
    });
  }
}

function drawSeaLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  ctx.fillStyle = gradient(ctx, h, spec.top, spec.bottom);
  ctx.fillRect(0, 0, tw, h);
  const rand = mulberry32(spec.seed);
  ctx.fillStyle = spec.accent ?? '#ffffff';
  for (let i = 0; i < 160; i++) {
    const y = rand() * h;
    const x = rand() * tw;
    const w = 6 + rand() * 30 * (0.4 + y / h);
    ctx.globalAlpha = 0.25 + rand() * 0.4;
    wrapped(tw, x, w, (cx) => ctx.fillRect(cx, y, w, Math.max(1, h * 0.012)));
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.fillRect(0, 0, tw, Math.max(1, h * 0.02));
}

function drawIslandsLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const rand = mulberry32(spec.seed);
  for (let x = 40; x < tw; x += h * (0.5 + rand() * 0.8)) {
    const w = h * (0.12 + rand() * 0.22);
    const y = h * (0.15 + rand() * 0.55);
    wrapped(tw, x, w, (cx) => {
      ctx.beginPath();
      ctx.moveTo(cx - w / 2, y);
      ctx.quadraticCurveTo(cx - w * 0.2, y + w * 0.5, cx, y + w * 0.9);
      ctx.quadraticCurveTo(cx + w * 0.25, y + w * 0.5, cx + w / 2, y);
      ctx.closePath();
      ctx.fillStyle = gradient(ctx, h, spec.top, spec.bottom);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(cx, y, w / 2, w * 0.09, 0, 0, TAU);
      ctx.fillStyle = spec.accent ?? '#9ccf6e';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + w * 0.15, y - w * 0.16, w * 0.12, 0, TAU);
      ctx.fill();
    });
  }
}

function drawCloudSeaLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const hs = ridge({ ...spec, kind: 'hills' }, tw);
  fillRidge(ctx, hs, tw, h, gradient(ctx, h, spec.top, spec.bottom));
  const rand = mulberry32(spec.seed + 9);
  for (let x = 0; x < tw; x += h * 0.06 + rand() * h * 0.06) {
    const r = h * (0.1 + rand() * 0.1);
    wrapped(tw, x, r, (cx) => {
      const cy = h - hs[Math.round(x) % tw] * h + r * 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = spec.top;
      ctx.fill();
    });
  }
}

function drawStarsLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const rand = mulberry32(spec.seed);
  for (let i = 0; i < 260; i++) {
    const x = rand() * tw;
    const y = rand() * h * (0.3 + 0.7 * rand());
    const r = rand() < 0.08 ? 1.6 : 0.6 + rand() * 0.7;
    ctx.globalAlpha = 0.35 + rand() * 0.65 * (1 - y / h);
    ctx.fillStyle = spec.top;
    wrapped(tw, x, 4, (cx) => {
      ctx.beginPath();
      ctx.arc(cx, y, r, 0, TAU);
      ctx.fill();
    });
  }
  ctx.globalAlpha = 1;
}

/** Gilan-style houses: whitewashed walls, wooden balconies and steep hipped roofs of red tiles, among trees. */
function drawVillageLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number): void {
  const rand = mulberry32(spec.seed);
  const roof = spec.accent ?? '#c4633a';
  // Ground strip
  ctx.fillStyle = spec.bottom;
  ctx.fillRect(0, h * 0.82, tw, h * 0.18);
  for (let x = 10; x < tw; ) {
    const w = h * (0.32 + rand() * 0.22);
    const wallH = w * (0.42 + rand() * 0.18);
    const tree = rand() < 0.45;
    const seed = Math.floor(rand() * 1e9);
    wrapped(tw, x + w / 2, w, (cx) => {
      const r = mulberry32(seed);
      const base = h * 0.86;
      if (tree) {
        ctx.fillStyle = '#4a7d4c';
        ctx.beginPath();
        ctx.arc(cx - w * 0.62, base - wallH * 1.25, w * 0.24, 0, TAU);
        ctx.arc(cx - w * 0.48, base - wallH * 1.55, w * 0.2, 0, TAU);
        ctx.fill();
        ctx.fillRect(cx - w * 0.58, base - wallH, w * 0.06, wallH);
      }
      // Walls and their shaded side
      ctx.fillStyle = spec.top;
      ctx.fillRect(cx - w / 2, base - wallH, w, wallH);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.08)';
      ctx.fillRect(cx + w * 0.22, base - wallH, w * 0.28, wallH);
      // Wooden balcony (talar) on the upper floor
      ctx.fillStyle = '#8a5a35';
      ctx.fillRect(cx - w / 2, base - wallH * 0.56, w, wallH * 0.06);
      for (let i = 0; i <= 6; i++) ctx.fillRect(cx - w / 2 + (i * w) / 6 - 1, base - wallH * 0.56, 2, wallH * 0.2);
      // Windows and a door
      ctx.fillStyle = '#5a6f7e';
      for (const fx of [-0.3, 0.05, 0.3]) ctx.fillRect(cx + w * fx - w * 0.05, base - wallH * 0.92, w * 0.1, wallH * 0.24);
      ctx.fillStyle = '#6b4428';
      ctx.fillRect(cx - w * 0.08, base - wallH * 0.34, w * 0.16, wallH * 0.34);
      // Steep hipped roof with tile rows
      const eave = w * 0.12;
      const peak = wallH * (0.75 + r() * 0.25);
      ctx.fillStyle = roof;
      ctx.beginPath();
      ctx.moveTo(cx - w / 2 - eave, base - wallH);
      ctx.lineTo(cx - w * 0.18, base - wallH - peak);
      ctx.lineTo(cx + w * 0.18, base - wallH - peak);
      ctx.lineTo(cx + w / 2 + eave, base - wallH);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(80, 30, 15, 0.35)';
      ctx.lineWidth = Math.max(1, h * 0.006);
      for (let k = 1; k < 4; k++) {
        const y = base - wallH - (peak * k) / 4;
        const inset = ((w / 2 + eave - w * 0.18) * k) / 4;
        ctx.beginPath();
        ctx.moveTo(cx - w / 2 - eave + inset, y);
        ctx.lineTo(cx + w / 2 + eave - inset, y);
        ctx.stroke();
      }
    });
    x += w + h * (0.08 + rand() * 0.5);
  }
}

/** A landmark standing at `at` of the screen width when the level starts (transparent around it). */
function drawLandmarkLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number, screenW: number): void {
  if (!spec.landmark) return;
  const size = h * 0.97;
  const width = landmarkWidth(spec.landmark) * size;
  const cx = (spec.at ?? 0.5) * screenW;
  wrapped(tw, cx, width / 2 + 4, (x) => drawLandmark(ctx, spec, x, h, size));
}

/** Draws a layer into a tw x h texture. `screenW` is the width of the screen it's shown on (landmarks use it). */
export function drawLayer(ctx: CanvasRenderingContext2D, spec: BackdropLayer, tw: number, h: number, screenW = tw): void {
  switch (spec.kind) {
    case 'landmark':
      return drawLandmarkLayer(ctx, spec, tw, h, screenW);
    case 'village':
      return drawVillageLayer(ctx, spec, tw, h);
    case 'city':
      return drawCityLayer(ctx, spec, tw, h);
    case 'canopy':
      return drawCanopyLayer(ctx, spec, tw, h);
    case 'sea':
      return drawSeaLayer(ctx, spec, tw, h);
    case 'islands':
      return drawIslandsLayer(ctx, spec, tw, h);
    case 'cloudsea':
      return drawCloudSeaLayer(ctx, spec, tw, h);
    case 'stars':
      return drawStarsLayer(ctx, spec, tw, h);
    default:
      return drawRidgeLayer(ctx, spec, tw, h);
  }
}

function drawCloud(ctx: CanvasRenderingContext2D, seed: number, light: string, shade: string): void {
  const rand = mulberry32(seed);
  const blobs: [number, number, number][] = [];
  const n = 5 + Math.floor(rand() * 3);
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const x = 70 + t * 370 + (rand() - 0.5) * 30;
    const r = 38 + Math.sin(t * Math.PI) * 52 + rand() * 18;
    blobs.push([x, 190 - r * 0.62, r]);
  }
  const shape = (dy: number, color: string) => {
    ctx.fillStyle = color;
    for (const [x, y, r] of blobs) {
      ctx.beginPath();
      ctx.arc(x, y + dy, r, 0, TAU);
      ctx.fill();
    }
    ctx.fillRect(70, 150 + dy, 370, 40);
  };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, 512, 200);
  ctx.clip();
  shape(8, shade);
  shape(0, light);
  ctx.restore();
}

function drawSky(ctx: CanvasRenderingContext2D, theme: Theme, w: number, h: number): void {
  const g = ctx.createLinearGradient(0, 0, 0, h);
  theme.sky.forEach((col, i) => g.addColorStop(i / (theme.sky.length - 1), col));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawSun(ctx: CanvasRenderingContext2D, theme: Theme, cx: number, cy: number, size: number): void {
  const r = size / 2;
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
  g.addColorStop(0, theme.sun.glow);
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, size, size);
  const core = r * 0.18;
  ctx.beginPath();
  ctx.arc(cx, cy, core, 0, TAU);
  ctx.fillStyle = theme.sun.core;
  ctx.fill();
  if (theme.sun.moon) {
    ctx.fillStyle = 'rgba(150, 150, 190, 0.35)';
    for (const [dx, dy, rr] of [
      [-0.3, -0.2, 0.22],
      [0.25, 0.1, 0.16],
      [-0.05, 0.35, 0.12],
    ]) {
      ctx.beginPath();
      ctx.arc(cx + dx * core, cy + dy * core, rr * core, 0, TAU);
      ctx.fill();
    }
  }
}

/** Pixels per unit for clouds shown at up to `scale`, so that the biggest are sharp too. */
const cloudDensity = (scale: number): number => Phaser.Math.Clamp(Math.ceil(scale * 4) / 4, 1, 2.5);

/** What the scenery's textures were painted for. */
interface Painted {
  theme: Theme;
  W: number;
  H: number;
  detail: number;
}

export class Backdrop {
  private readonly objects: Phaser.GameObjects.GameObject[] = [];
  private layers: LiveLayer[] = [];
  private clouds: Cloud[] = [];
  /** Grey rain clouds and the sun, for levels with weather. */
  private stormClouds: Cloud[] = [];
  private sun: Phaser.GameObjects.Image | null = null;
  private overcast = 0;
  private snow = 0;
  private W = 0;
  private H = 0;
  /** Clouds come and go this far outside the screen: more than half of the widest one. */
  private margin = 0;

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly layer: Phaser.GameObjects.Layer,
    private readonly theme: Theme,
  ) {}

  /**
   * (Re)builds everything for a canvas of W x H pixels. `detail`: how many of them there are for every pixel the
   * scenery is designed in, on screens finer than that (quality.ts): the picture is the same, only sharper.
   */
  build(W: number, H: number, detail: number): void {
    // Built again for another canvas during a run, the sky goes on as it was.
    const along = (clouds: Cloud[]) => clouds.map((c) => c.x / (this.W + 2 * this.margin));
    const clouds = along(this.clouds);
    const stormClouds = along(this.stormClouds);
    this.clear();
    this.W = W;
    this.H = H;
    this.margin = H * 0.45;
    const span = W + 2 * this.margin;
    const { scene, theme } = this;
    // Driven again, a level's scenery is there already.
    const last = scene.registry.get('scenery') as Painted | undefined;
    const painted = last?.theme === theme && last.W === W && last.H === H && last.detail === detail;
    scene.registry.set('scenery', { theme, W, H, detail } satisfies Painted);
    const paint = (key: string, w: number, h: number, draw: Draw, density?: number) => {
      if (!painted) pixelTexture(scene, key, w, h, draw, density);
    };

    // (A little taller than the screen: at its very edges, a repeating texture's top and bottom rows blend.)
    paint('bg-sky', 4, 512, (c) => drawSky(c, theme, 4, 512));
    this.add(
      scene.add
        .image(0, -4, 'bg-sky')
        .setOrigin(0, 0)
        .setDisplaySize(W, H + 8),
    );

    const sunSize = H * 0.62 * (theme.sun.size ?? 1);
    const sunPx = Phaser.Math.Clamp(Math.ceil(sunSize), 512, 1024);
    paint('bg-sun', sunPx, sunPx, (c) => drawSun(c, theme, sunPx / 2, sunPx / 2, sunPx));
    this.sun = scene.add.image(W * theme.sun.x, H * theme.sun.y, 'bg-sun').setDisplaySize(sunSize, sunSize);
    this.add(this.sun);

    const [light, shade] = theme.cloudColors ?? ['#ffffff', '#c4dcf0'];
    const fine = cloudDensity((H / 1100) * 1.15);
    for (let i = 0; i < 3; i++) paint(`bg-cloud-${i}`, 512, 200, (c) => drawCloud(c, 101 + i * 17, light, shade), fine);
    const rand = mulberry32(77);
    for (let i = 0; i < theme.cloudCount; i++) {
      const scale = (H / 1100) * (0.55 + rand() * 0.6);
      const img = scene.add
        .image(0, 0, `bg-cloud-${i % 3}`)
        .setScale(scale / fine)
        .setAlpha(0.95);
      this.add(img);
      const x = rand();
      this.clouds.push({ img, x: (clouds[i] ?? x) * span, y: H * (0.07 + rand() * 0.33), speed: (4 + rand() * 9) * detail, par: 0.015 + rand() * 0.03 });
    }

    if (theme.weather || theme.snow) {
      // Rain clouds, low and grey, that roll in with bad weather (see setOvercast); snow clouds are paler.
      const [cl, cs] = theme.snow ? ['#d3dae2', '#a6b1bd'] : ['#aab5c2', '#76828f'];
      const fineStorm = cloudDensity((H / 1100) * 1.9);
      for (let i = 0; i < 3; i++) paint(`bg-cloud-dark-${i}`, 512, 200, (c) => drawCloud(c, 211 + i * 13, cl, cs), fineStorm);
      const r2 = mulberry32(91);
      for (let i = 0; i < 9; i++) {
        const scale = (H / 1100) * (1.0 + r2() * 0.9);
        const img = scene.add
          .image(0, 0, `bg-cloud-dark-${i % 3}`)
          .setScale(scale / fineStorm)
          .setAlpha(0);
        this.add(img);
        const x = r2();
        this.stormClouds.push({ img, x: (stormClouds[i] ?? x) * span, y: H * (0.02 + r2() * 0.3), speed: (10 + r2() * 14) * detail, par: 0.02 + r2() * 0.03 });
      }
    }

    theme.layers.forEach((spec, i) => {
      const h = Math.max(32, Math.round(H * spec.heightFrac));
      // The layer in design units. A landmark's strip is wider than the screen, so it never shows twice at once.
      const dh = h / detail;
      const dw = W / detail;
      const tw = spec.kind === 'landmark' ? Math.min(Math.floor(4096 / detail), Math.max(2048, Math.ceil(dw * 1.35))) : 2048;
      const key = `bg-layer-${i}`;
      paint(key, tw, dh, (c) => drawLayer(c, spec, tw, dh, dw), detail);
      const baseY = H * spec.baseFrac;
      const tile = scene.add.tileSprite(0, baseY, W, h, key).setOrigin(0, 1);
      this.add(tile);
      // Solid layers get a filler below them, so vertical parallax never shows a gap.
      const solid = spec.kind !== 'stars' && spec.kind !== 'islands' && spec.kind !== 'landmark';
      const fill = solid ? scene.add.rectangle(0, baseY - 1, W, H, hex(spec.bottom)).setOrigin(0, 0) : null;
      if (fill) this.add(fill);
      let snowTile: Phaser.GameObjects.TileSprite | null = null;
      let snowFill: Phaser.GameObjects.Rectangle | null = null;
      const snowy = theme.snow ? snowyLayer(spec) : null;
      if (snowy) {
        paint(`${key}-snow`, tw, dh, (c) => drawLayer(c, snowy, tw, dh, dw), detail);
        snowTile = scene.add.tileSprite(0, baseY, W, h, `${key}-snow`).setOrigin(0, 1).setAlpha(0);
        this.add(snowTile);
        snowFill = scene.add.rectangle(0, baseY - 1, W, H, hex(snowy.bottom)).setOrigin(0, 0).setAlpha(0);
        this.add(snowFill);
      }
      this.layers.push({ spec, tile, fill, snowTile, snowFill, baseY });
    });
    this.applySnow();
  }

  /**
   * @param worldX camera centre in world pixels
   * @param worldDy camera centre height relative to the start, in world pixels (negative = higher)
   * @param scale fixed world->screen scale (not the speed zoom, so zooming doesn't slide the scenery)
   */
  update(worldX: number, worldDy: number, scale: number, dt: number): void {
    const { W, H } = this;
    for (const l of this.layers) {
      l.tile.tilePositionX = worldX * scale * l.spec.px;
      // In whole pixels: half-covered ones at a tile's top edge would show a line of its bottom row there.
      const y = Math.round(l.baseY + Phaser.Math.Clamp(-worldDy * scale * l.spec.py, -H * 0.3, H * 0.3));
      l.tile.y = y;
      if (l.fill) l.fill.y = y - 1;
      if (l.snowTile) {
        l.snowTile.tilePositionX = l.tile.tilePositionX;
        l.snowTile.y = y;
      }
      if (l.snowFill) l.snowFill.y = y - 1;
    }
    const span = W + 2 * this.margin;
    for (const c of [...this.clouds, ...this.stormClouds]) {
      c.x -= c.speed * dt;
      const sx = c.x - worldX * scale * c.par;
      const wrappedX = (((sx % span) + span) % span) - this.margin;
      const shift = Phaser.Math.Clamp(-worldDy * scale * c.par, -H * 0.2, H * 0.2);
      c.img.setPosition(wrappedX, c.y + shift);
    }
  }

  /** Bad weather (0..1): grey clouds roll in and the sun fades. */
  setOvercast(v: number): void {
    if (Math.abs(v - this.overcast) < 0.002) return;
    this.overcast = v;
    this.sun?.setAlpha(1 - v * 0.92);
    for (const c of this.stormClouds) c.img.setAlpha(v * 0.97);
    for (const c of this.clouds) c.img.setAlpha(0.95 * (1 - v * 0.5));
  }

  /** Snow on the hills (0..1): the far mountains turn white first, the near hills as the snow reaches them. */
  setSnow(v: number): void {
    if (Math.abs(v - this.snow) < 0.004) return;
    this.snow = v;
    this.applySnow();
  }

  private applySnow(): void {
    const n = this.layers.length;
    this.layers.forEach((l, i) => {
      const lead = 1 - i / Math.max(1, n - 1); // far layers are higher up: they're white sooner
      const a = Phaser.Math.Clamp(this.snow * (1 + lead), 0, 1);
      l.snowTile?.setAlpha(a);
      l.snowFill?.setAlpha(a);
    });
  }

  private add(obj: Phaser.GameObjects.GameObject): void {
    this.layer.add(obj);
    this.objects.push(obj);
  }

  private clear(): void {
    for (const o of this.objects) o.destroy();
    this.objects.length = 0;
    this.layers = [];
    this.clouds = [];
    this.stormClouds = [];
    this.sun = null;
    this.overcast = -1;
  }

  destroy(): void {
    this.clear();
  }
}

/** A small picture of a theme (level select thumbnails): sky, scenery and the ground. */
/**
 * A small painting of a theme: sky, background layers and a strip of ground. `road` gives the ground's top at
 * each point across (0 to 1), as a fraction of the height; by default a gentle hill.
 */
export function drawThemePreview(ctx: CanvasRenderingContext2D, theme: Theme, W: number, H: number, road?: (t: number) => number): void {
  drawSky(ctx, theme, W, H);
  drawSun(ctx, theme, W * theme.sun.x, H * theme.sun.y, H * 0.75 * (theme.sun.size ?? 1));
  for (const spec of theme.layers) {
    const h = Math.max(8, Math.round(H * spec.heightFrac));
    const layer = document.createElement('canvas');
    layer.width = Math.round(W * 1.6);
    layer.height = h;
    const lctx = layer.getContext('2d');
    if (!lctx) continue;
    // The layer is squeezed to 0.75 of its width below, so landmarks get drawn that much wider apart.
    drawLayer(lctx, spec, layer.width, h, W / 0.75);
    const baseY = H * spec.baseFrac;
    ctx.drawImage(layer, -W * 0.1, baseY - h, layer.width * 0.75, h);
    if (spec.kind !== 'stars' && spec.kind !== 'islands' && spec.kind !== 'landmark') {
      ctx.fillStyle = spec.bottom;
      ctx.fillRect(0, baseY - 0.5, W, H - baseY + 1);
    }
  }
  // Ground strip with a gentle hill
  const g = theme.ground;
  const toCss = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
  const top = road ?? ((t: number) => 0.8 + Math.sin(t * Math.PI * 1.4 + 0.6) * 0.05);
  const ground = (offset: number, color: string) => {
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, H * top(x / W) + offset);
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  };
  ground(0, toCss(g.top));
  ground(H * 0.035, toCss(g.layers[0].color));
  if (g.surface === 'asphalt' && g.line !== undefined) {
    ctx.strokeStyle = toCss(g.line);
    ctx.lineWidth = Math.max(1, H * 0.008);
    ctx.setLineDash([H * 0.05, H * 0.05]);
    ctx.beginPath();
    for (let x = 0; x <= W; x += 4) ctx.lineTo(x, H * top(x / W) + H * 0.015);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}
