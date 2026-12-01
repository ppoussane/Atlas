import type { BikeBodyDef, Pt } from './carData';

// Canvas 2D drawing for the motorcycles and their riders, in meters (y down, bike facing right), like carDraw.ts.
// A bike is drawn in four pieces so its suspension can move: the body (frame, engine, plastics or fairing, and
// the rider), two wheels, the swingarm (pivot to rear axle) and the lower fork tubes (sliding into the upper ones).
// The coordinates below follow the TRAIL and RACE frames in models/bikes.ts.

const TAU = Math.PI * 2;
const OUT = '#1b1e24';

function fill(ctx: CanvasRenderingContext2D, d: string, color: string | CanvasGradient, stroke: string | null = OUT, lw = 0.016): void {
  const p = new Path2D(d);
  ctx.fillStyle = color;
  ctx.fill(p);
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke(p);
  }
}

/** A thick rounded stroke with a dark edge: arms, legs, frame tubes. */
function limb(ctx: CanvasRenderingContext2D, pts: Pt[], w: number, color: string, edge: string | null = OUT): void {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  if (edge) {
    ctx.lineWidth = w + 0.026;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
  ctx.lineWidth = w;
  ctx.strokeStyle = color;
  ctx.stroke();
}

function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string | CanvasGradient, edge: string | null = null, lw = 0.014): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
}

function vgrad(ctx: CanvasRenderingContext2D, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, angle = 0, weight = 700): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  // Drawn at 100px and scaled down: browsers handle tiny font sizes badly.
  ctx.scale(size / 100, size / 100);
  ctx.font = `${weight} 100px Fredoka, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(s, 0, 0);
  ctx.restore();
}

/** The fork: from the steering head to the front axle. */
export function forkGeometry(def: BikeBodyDef): { ux: number; uy: number; len: number } {
  const [hx, hy] = def.head;
  const dx = def.wheelFront.x - hx;
  const dy = def.wheelFront.y - hy;
  const len = Math.hypot(dx, dy);
  return { ux: dx / len, uy: dy / len, len };
}

/** The swingarm at rest: from the pivot to the rear axle. */
export function swingarmGeometry(def: BikeBodyDef): { angle: number; len: number } {
  const [px, py] = def.pivot;
  return { angle: Math.atan2(def.wheelRear.y - py, def.wheelRear.x - px), len: Math.hypot(def.wheelRear.x - px, def.wheelRear.y - py) };
}

/** Share of the fork covered by the upper tubes (drawn on the body) and by the sliding lower tubes. */
const UPPER = 0.6;
export const LOWER = 0.62;

// ------------------------------------------------------------------ wheels

export function drawBikeWheel(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const r = def.wheelRadius;
  const b = def.bike;
  const trail = b.type === 'trail';
  // Tyre
  disc(ctx, 0, 0, r, '#23252b');
  if (trail) {
    // Knobbly tread
    ctx.fillStyle = '#2f3239';
    const knobs = 26;
    for (let i = 0; i < knobs; i++) {
      ctx.save();
      ctx.rotate((i / knobs) * TAU);
      ctx.beginPath();
      ctx.roundRect(-0.028, -r - 0.012, 0.056, 0.05, 0.01);
      ctx.fill();
      ctx.restore();
    }
  } else {
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.86, Math.PI * 1.1, Math.PI * 1.6);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 0.02;
    ctx.stroke();
  }
  const rim = r * (trail ? 0.8 : 0.74);
  // Rim
  ctx.beginPath();
  ctx.arc(0, 0, rim, 0, TAU);
  ctx.lineWidth = trail ? 0.035 : 0.05;
  ctx.strokeStyle = b.rim;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rim - 0.018, Math.PI * 1.1, Math.PI * 1.5);
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();

  // Brake disc
  const dr = r * (trail ? 0.42 : 0.56);
  ctx.beginPath();
  ctx.arc(0, 0, dr, 0, TAU);
  ctx.lineWidth = trail ? 0.035 : 0.05;
  ctx.strokeStyle = '#b9c0c9';
  ctx.stroke();
  if (!trail) {
    ctx.fillStyle = '#6b727c';
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * TAU;
      disc(ctx, Math.cos(a) * dr, Math.sin(a) * dr, 0.008, '#6b727c');
    }
  }

  if (trail) {
    // Wire spokes
    ctx.strokeStyle = '#c9ced6';
    ctx.lineWidth = 0.008;
    for (let k = 0; k < 18; k++) {
      const a = (k / 18) * TAU;
      const b2 = a + 0.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 0.045, Math.sin(a) * 0.045);
      ctx.lineTo(Math.cos(b2) * (rim - 0.015), Math.sin(b2) * (rim - 0.015));
      ctx.stroke();
    }
  } else {
    // Five split spokes in the rim colour
    ctx.strokeStyle = b.rim;
    ctx.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU;
      for (const off of [-0.16, 0.16]) {
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 0.05, Math.sin(a) * 0.05);
        ctx.lineTo(Math.cos(a + off) * (rim - 0.01), Math.sin(a + off) * (rim - 0.01));
        ctx.lineWidth = 0.026;
        ctx.stroke();
      }
    }
  }
  // Hub
  disc(ctx, 0, 0, 0.055, '#c9ced6', OUT, 0.01);
  disc(ctx, 0, 0, 0.022, '#5d636c');
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.006, 0, TAU);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = '#0f1013';
  ctx.stroke();
}

// --------------------------------------------------------------- moving parts

/** The swingarm in its own frame: pivot at (0, 0), rear axle at (len, 0). */
export function drawSwingarm(ctx: CanvasRenderingContext2D, def: BikeBodyDef, len: number): void {
  const trail = def.bike.type === 'trail';
  // Chain on top
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0.02, -0.06);
  ctx.lineTo(len, -(trail ? 0.085 : 0.075));
  ctx.moveTo(0.04, 0.05);
  ctx.lineTo(len, 0.07);
  ctx.lineWidth = 0.018;
  ctx.strokeStyle = '#3a3e45';
  ctx.stroke();
  disc(ctx, len, 0, trail ? 0.09 : 0.08, '#2f333a', OUT, 0.01);
  // Arm: tapers towards the axle; the race arm is a curved "banana"
  const t0 = trail ? 0.05 : 0.065;
  const t1 = 0.035;
  const bow = trail ? 0 : -0.05;
  const d = `M -0.03 ${-t0} Q ${len * 0.5} ${-t0 + bow} ${len + 0.03} ${-t1} L ${len + 0.03} ${t1} Q ${len * 0.5} ${t0 + bow * 0.4} -0.03 ${t0} Z`;
  fill(ctx, d, vgrad(ctx, -t0, t0, ['#e9edf2', '#a7afba', '#7d8590']), OUT, 0.014);
  disc(ctx, 0, 0, 0.04, '#5d636c', OUT, 0.01);
  disc(ctx, len, 0, 0.03, '#c9ced6', OUT, 0.01);
  // Chain adjuster block
  ctx.fillStyle = def.bike.stripe;
  ctx.fillRect(len - 0.11, -0.02, 0.05, 0.04);
}

/** The lower fork tubes in their own frame: axle at (0, 0), the tubes going up (negative y). */
export function drawForkLower(ctx: CanvasRenderingContext2D, def: BikeBodyDef, len: number): void {
  const b = def.bike;
  const trail = b.type === 'trail';
  const h = len * LOWER;
  // Inner tube
  fill(ctx, `M -0.025 ${-h} L 0.025 ${-h} L 0.03 -0.02 L -0.03 -0.02 Z`, b.fork, OUT, 0.012);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.fillRect(-0.014, -h + 0.01, 0.008, h - 0.05);
  if (trail) {
    // Fork guard
    fill(ctx, `M -0.045 -0.04 L -0.04 ${-h * 0.55} L 0.04 ${-h * 0.62} L 0.05 -0.06 Z`, b.main, OUT, 0.012);
  }
  // Axle foot and brake caliper (behind the leg)
  fill(ctx, 'M -0.05 -0.07 L 0.04 -0.07 L 0.045 0.03 Q 0 0.06 -0.05 0.03 Z', '#2a2e35', OUT, 0.012);
  const cr = def.wheelRadius * (trail ? 0.42 : 0.56);
  ctx.save();
  ctx.rotate(trail ? 0.9 : 0.8);
  ctx.beginPath();
  ctx.roundRect(-0.04, -cr - 0.05, 0.08, 0.1, 0.02);
  ctx.fillStyle = trail ? '#3a3e45' : '#c4161c';
  ctx.fill();
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.restore();
  disc(ctx, 0, 0, 0.026, '#c9ced6', OUT, 0.008);
}

/** Swingarm and lower fork at rest (for the garage preview, where nothing moves). */
export function drawBikeLinks(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const sw = swingarmGeometry(def);
  ctx.save();
  ctx.translate(def.pivot[0], def.pivot[1]);
  ctx.rotate(sw.angle);
  drawSwingarm(ctx, def, sw.len);
  ctx.restore();
  const fk = forkGeometry(def);
  ctx.save();
  ctx.translate(def.wheelFront.x, def.wheelFront.y);
  ctx.rotate(Math.atan2(-fk.ux, fk.uy));
  drawForkLower(ctx, def, fk.len);
  ctx.restore();
}

/** The upper fork tubes and the clamps: from the steering head down along the fork. */
function upperFork(ctx: CanvasRenderingContext2D, def: BikeBodyDef, color: string): void {
  const fk = forkGeometry(def);
  const [hx, hy] = def.head;
  const end: Pt = [hx + fk.ux * fk.len * UPPER, hy + fk.uy * fk.len * UPPER];
  limb(ctx, [[hx - fk.ux * 0.03, hy - fk.uy * 0.03], end], 0.072, color);
  limb(ctx, [[hx + fk.ux * 0.04 - 0.012, hy + fk.uy * 0.04], [end[0] - 0.012, end[1]]], 0.012, 'rgba(255,255,255,0.25)', null);
  // Top and bottom clamps
  for (const t of [0.02, 0.2]) {
    const cx = hx + fk.ux * fk.len * t;
    const cy = hy + fk.uy * fk.len * t;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(-fk.ux, fk.uy));
    ctx.beginPath();
    ctx.roundRect(-0.07, -0.025, 0.12, 0.05, 0.015);
    ctx.fillStyle = '#3a3e45';
    ctx.fill();
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.restore();
  }
}

// ------------------------------------------------------------------ trail bike

function drawTrail(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const b = def.bike;
  // Rear frame and shock
  limb(ctx, [[-0.1, -0.27], [-0.68, -0.34]], 0.04, b.frame);
  limb(ctx, [[-0.06, 0.0], [-0.54, -0.3]], 0.036, b.frame);
  limb(ctx, [[-0.15, -0.22], [-0.3, 0.12]], 0.05, '#3a3e45');
  ctx.strokeStyle = b.stripe;
  ctx.lineWidth = 0.022;
  for (let i = 0; i < 6; i++) {
    const t = 0.15 + i * 0.12;
    const x = -0.15 - 0.15 * t;
    const y = -0.22 + 0.34 * t;
    ctx.beginPath();
    ctx.moveTo(x - 0.045, y + 0.01);
    ctx.lineTo(x + 0.045, y - 0.01);
    ctx.stroke();
  }

  // Engine: crankcase, cylinder with fins, clutch cover, skid plate
  fill(ctx, 'M -0.12 0.0 Q -0.15 0.28 0.04 0.29 L 0.3 0.29 Q 0.38 0.27 0.36 0.12 L 0.31 -0.02 Z', vgrad(ctx, -0.02, 0.29, ['#7a828d', '#4a5059', '#30343b']), OUT, 0.018);
  fill(ctx, 'M 0.02 -0.01 L 0.1 -0.22 L 0.31 -0.15 L 0.31 0.04 Z', vgrad(ctx, -0.22, 0.04, ['#8e96a1', '#5a616b']), OUT, 0.016);
  ctx.strokeStyle = 'rgba(20, 22, 26, 0.55)';
  ctx.lineWidth = 0.01;
  for (let i = 1; i < 5; i++) {
    const t = i / 5;
    ctx.beginPath();
    ctx.moveTo(0.02 + 0.08 * t + 0.01, -0.01 - 0.21 * t);
    ctx.lineTo(0.3, 0.04 - 0.19 * t);
    ctx.stroke();
  }
  disc(ctx, 0.04, 0.15, 0.085, vgrad(ctx, 0.07, 0.23, ['#d9dee5', '#8b939e']), OUT, 0.012);
  disc(ctx, 0.04, 0.15, 0.03, '#5d636c');
  fill(ctx, 'M -0.06 0.27 L 0.33 0.27 Q 0.41 0.27 0.39 0.31 L 0.36 0.34 L -0.02 0.34 Z', '#2b2f36', OUT, 0.012);

  // Main frame
  limb(ctx, [[0.42, -0.4], [-0.06, -0.24], [-0.1, 0.1]], 0.058, b.frame);
  limb(ctx, [[0.42, -0.38], [0.33, -0.06], [0.32, 0.04]], 0.048, b.frame);

  // Exhaust: header round the engine, then the silencer up under the tail
  limb(ctx, [[0.29, -0.1], [0.38, 0.04], [0.28, 0.2], [-0.04, 0.21], [-0.26, 0.0], [-0.38, -0.13]], 0.034, '#9aa2ad');
  fill(ctx, 'M -0.33 -0.08 L -0.84 -0.25 Q -0.9 -0.27 -0.92 -0.2 L -0.9 -0.14 Q -0.88 -0.1 -0.83 -0.11 L -0.35 0.01 Z', vgrad(ctx, -0.27, 0.01, ['#e6eaef', '#a3abb6', '#727a85']), OUT, 0.014);
  fill(ctx, 'M -0.84 -0.25 Q -0.9 -0.27 -0.92 -0.2 L -0.9 -0.14 Q -0.88 -0.1 -0.83 -0.11 Z', '#3a3e45', null);

  upperFork(ctx, def, '#2f333a');

  // Rear fender sweeping up to the tail, and the side plate with the number
  fill(ctx, 'M -0.5 -0.37 Q -0.8 -0.37 -1.05 -0.44 L -1.06 -0.4 Q -0.82 -0.31 -0.5 -0.27 Z', b.second, OUT, 0.014);
  fill(ctx, 'M -0.62 -0.31 L -0.2 -0.31 Q -0.12 -0.3 -0.13 -0.2 L -0.16 -0.06 L -0.42 -0.03 Q -0.6 -0.08 -0.64 -0.2 Z', b.second, OUT, 0.014);
  text(ctx, b.number, -0.38, -0.17, 0.14, b.stripe, -0.05);

  // Seat
  fill(ctx, 'M -0.68 -0.33 Q -0.68 -0.4 -0.6 -0.4 L 0.02 -0.42 Q 0.14 -0.43 0.2 -0.46 L 0.22 -0.4 Q 0.1 -0.35 0.0 -0.34 L -0.62 -0.31 Z', b.seat, OUT, 0.014);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.fillRect(-0.58, -0.405, 0.5, 0.012);

  // Tank and radiator shroud (the big plastic panel with the stripe and decal)
  fill(ctx, 'M 0.1 -0.44 Q 0.26 -0.5 0.42 -0.44 L 0.46 -0.3 L 0.12 -0.32 Z', b.main, OUT, 0.014);
  fill(
    ctx,
    'M 0.12 -0.4 L 0.46 -0.42 Q 0.5 -0.3 0.44 -0.12 L 0.34 0.0 Q 0.22 -0.06 0.14 -0.12 Q 0.08 -0.26 0.12 -0.4 Z',
    vgrad(ctx, -0.42, 0.0, [b.main, b.main, shade(b.main, -0.25)]),
    OUT,
    0.016,
  );
  fill(ctx, 'M 0.18 -0.3 L 0.45 -0.32 L 0.44 -0.24 L 0.19 -0.22 Z', b.stripe, null);
  text(ctx, b.decal, 0.31, -0.14, 0.085, b.second, -0.08);

  // Front number plate with a small headlight, and the high front fender
  fill(ctx, 'M 0.45 -0.54 Q 0.56 -0.56 0.6 -0.5 L 0.6 -0.3 Q 0.56 -0.24 0.5 -0.26 Z', b.main, OUT, 0.014);
  disc(ctx, 0.585, -0.38, 0.03, '#fff6d6', OUT, 0.008);
  fill(ctx, 'M 0.5 -0.2 Q 0.76 -0.26 1.02 -0.14 L 1.0 -0.1 Q 0.76 -0.18 0.52 -0.13 Z', b.second, OUT, 0.014);

  // Handlebar
  limb(ctx, [[0.44, -0.46], [0.4, -0.56], [0.33, -0.6]], 0.026, '#3a3e45');
}

// ------------------------------------------------------------------ race bike

function drawRace(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const b = def.bike;
  // Frame spar between the seat and the fairing
  fill(ctx, 'M -0.16 -0.32 L 0.42 -0.42 L 0.4 -0.3 L -0.12 -0.18 Z', b.frame, OUT, 0.014);
  // Side exhaust (titanium)
  fill(ctx, 'M -0.18 0.2 L -0.44 0.07 Q -0.5 0.05 -0.52 0.11 L -0.5 0.17 Q -0.47 0.21 -0.42 0.19 L -0.2 0.3 Z', vgrad(ctx, 0.05, 0.3, ['#e8d6b8', '#a98f6a', '#6f5d44']), OUT, 0.014);
  fill(ctx, 'M -0.44 0.07 Q -0.5 0.05 -0.52 0.11 L -0.5 0.17 Q -0.47 0.21 -0.42 0.19 Z', '#2f333a', null);

  upperFork(ctx, def, '#2b2f36');

  // Tail section: pointed, with a stripe, open underneath
  fill(ctx, 'M -0.2 -0.3 L -0.52 -0.32 Q -0.8 -0.36 -1.0 -0.47 L -0.98 -0.42 Q -0.86 -0.28 -0.6 -0.2 L -0.2 -0.18 Z', b.main, OUT, 0.016);
  fill(ctx, 'M -0.5 -0.27 Q -0.75 -0.3 -0.93 -0.4 L -0.9 -0.36 Q -0.74 -0.25 -0.5 -0.22 Z', b.second, null);
  fill(ctx, 'M -0.62 -0.2 L -0.84 -0.12 L -0.8 -0.08 L -0.6 -0.15 Z', '#2b2f36', OUT, 0.012);

  // Seat
  fill(ctx, 'M -0.56 -0.33 Q -0.5 -0.38 -0.4 -0.37 L -0.14 -0.34 L -0.14 -0.29 L -0.54 -0.29 Z', b.seat, OUT, 0.012);

  // Fairing: nose, side panel and belly pan, kept clear of the front wheel
  const fairing =
    'M 0.44 -0.54 Q 0.74 -0.48 0.93 -0.29 L 0.91 -0.22 Q 0.72 -0.15 0.57 -0.13 Q 0.4 -0.08 0.37 0.1 L 0.33 0.36 Q 0.29 0.43 0.18 0.43 L -0.1 0.43 Q -0.2 0.41 -0.2 0.31 L -0.16 0.02 L -0.06 -0.28 Z';
  fill(ctx, fairing, vgrad(ctx, -0.54, 0.43, [shade(b.main, 0.2), b.main, shade(b.main, -0.3)]), OUT, 0.018);
  ctx.save();
  ctx.clip(new Path2D(fairing));
  // Colour block on the lower fairing, stripe along it
  fill(ctx, 'M -0.3 0.12 L 0.5 0.0 L 0.5 0.5 L -0.3 0.5 Z', b.second, null);
  fill(ctx, 'M -0.3 0.07 L 0.55 -0.06 L 0.55 -0.02 L -0.3 0.11 Z', b.stripe, null);
  ctx.restore();
  // Race number in a roundel, and the model name
  disc(ctx, 0.12, -0.12, 0.1, '#f7f8fa', OUT, 0.01);
  text(ctx, b.number, 0.12, -0.115, 0.12, '#1b1e24');
  text(ctx, b.decal, 0.1, 0.26, b.decal.length > 6 ? 0.07 : 0.09, b.stripe === b.second ? '#ffffff' : b.stripe, -0.04);
  // Air intake and headlight slit in the nose
  fill(ctx, 'M 0.8 -0.3 L 0.9 -0.26 L 0.88 -0.23 L 0.78 -0.26 Z', '#14161a', null);
  // Winglet
  fill(ctx, 'M 0.58 -0.31 L 0.76 -0.35 L 0.78 -0.29 L 0.6 -0.26 Z', b.second, OUT, 0.012);
  // Windscreen
  fill(ctx, 'M 0.44 -0.54 Q 0.5 -0.66 0.66 -0.6 L 0.78 -0.43 Q 0.62 -0.5 0.44 -0.54 Z', 'rgba(40, 50, 64, 0.82)', OUT, 0.012);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 0.012;
  ctx.beginPath();
  ctx.moveTo(0.5, -0.58);
  ctx.quadraticCurveTo(0.6, -0.6, 0.68, -0.54);
  ctx.stroke();

  // Tank
  fill(ctx, 'M -0.14 -0.31 Q 0.04 -0.52 0.3 -0.48 L 0.44 -0.47 L 0.38 -0.3 L -0.1 -0.26 Z', vgrad(ctx, -0.52, -0.26, [shade(b.main, 0.25), b.main]), OUT, 0.016);
  // Rear-set footpeg and clip-on
  disc(ctx, -0.3, 0.05, 0.022, '#9aa2ad', OUT, 0.008);
  limb(ctx, [[0.46, -0.4], [0.41, -0.33]], 0.024, '#3a3e45');
}

// --------------------------------------------------------------------- riders

/** Lightens (amount > 0) or darkens a #rrggbb colour. */
function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount));
  const r = ch((n >> 16) & 255);
  const g = ch((n >> 8) & 255);
  const b = ch(n & 255);
  return `rgb(${r}, ${g}, ${b})`;
}

interface Pose {
  hip: Pt;
  knee: Pt;
  ankle: Pt;
  toe: Pt;
  shoulder: Pt;
  elbow: Pt;
  hand: Pt;
  head: Pt;
  headR: number;
  /** Torso outline: back (hip to shoulder) and front, as SVG path data. */
  torso: string;
}

const TRAIL_POSE: Pose = {
  hip: [-0.24, -0.45],
  knee: [0.13, -0.38],
  ankle: [-0.02, 0.06],
  toe: [0.1, 0.09],
  shoulder: [0.0, -0.9],
  elbow: [0.2, -0.79],
  hand: [0.34, -0.6],
  head: [0.1, -1.07],
  headR: 0.135,
  torso: 'M -0.34 -0.42 Q -0.36 -0.7 -0.16 -0.96 Q -0.02 -1.0 0.1 -0.94 Q 0.14 -0.7 0.0 -0.42 Z',
};

const RACE_POSE: Pose = {
  hip: [-0.42, -0.4],
  knee: [0.04, -0.2],
  ankle: [-0.3, 0.0],
  toe: [-0.2, 0.04],
  shoulder: [0.12, -0.57],
  elbow: [0.22, -0.38],
  hand: [0.41, -0.33],
  head: [0.29, -0.62],
  headR: 0.122,
  torso: 'M -0.52 -0.4 Q -0.5 -0.58 -0.26 -0.66 Q -0.02 -0.73 0.18 -0.64 Q 0.2 -0.52 0.08 -0.47 Q -0.16 -0.4 -0.3 -0.33 Z',
};

function drawRider(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const race = def.bike.type === 'race';
  const p = race ? RACE_POSE : TRAIL_POSE;
  const s = def.rider;

  // Leg: thigh, shin, boot
  limb(ctx, [p.hip, p.knee], race ? 0.15 : 0.16, s.suit2);
  limb(ctx, [p.knee, p.ankle], race ? 0.11 : 0.12, race ? s.suit2 : s.suit2);
  // Stripe down the leg
  limb(ctx, [[p.hip[0] + 0.02, p.hip[1] - 0.05], [p.knee[0] - 0.02, p.knee[1] - 0.05]], 0.02, s.stripe, null);
  // Boot
  const bootTop: Pt = [p.knee[0] + (p.ankle[0] - p.knee[0]) * (race ? 0.45 : 0.3), p.knee[1] + (p.ankle[1] - p.knee[1]) * (race ? 0.45 : 0.3)];
  limb(ctx, [bootTop, p.ankle], race ? 0.115 : 0.13, s.boots);
  limb(ctx, [p.ankle, p.toe], race ? 0.07 : 0.08, s.boots);
  if (!race) {
    // Boot buckles
    for (const t of [0.35, 0.6, 0.85]) {
      const x = bootTop[0] + (p.ankle[0] - bootTop[0]) * t;
      const y = bootTop[1] + (p.ankle[1] - bootTop[1]) * t;
      limb(ctx, [[x - 0.05, y + 0.005], [x + 0.05, y - 0.005]], 0.014, '#9aa2ad', null);
    }
    disc(ctx, p.knee[0], p.knee[1], 0.055, shade(s.suit2, -0.2), OUT, 0.01);
  } else {
    // Knee slider
    fill(ctx, `M ${p.knee[0] - 0.03} ${p.knee[1] + 0.02} L ${p.knee[0] + 0.07} ${p.knee[1] - 0.02} L ${p.knee[0] + 0.08} ${p.knee[1] + 0.06} L ${p.knee[0] - 0.01} ${p.knee[1] + 0.08} Z`, '#d9dee5', OUT, 0.01);
  }

  // Torso (jersey or leathers), with a back protector hump on the race suit
  fill(ctx, p.torso, vgrad(ctx, p.shoulder[1] - 0.1, p.hip[1] + 0.05, [shade(s.suit, 0.15), s.suit, shade(s.suit, -0.2)]), OUT, 0.02);
  if (race) {
    fill(ctx, 'M -0.2 -0.66 Q 0.0 -0.78 0.16 -0.68 Q 0.06 -0.64 -0.2 -0.62 Z', shade(s.suit, -0.15), OUT, 0.014);
    fill(ctx, 'M -0.45 -0.42 Q -0.3 -0.52 0.06 -0.56 L 0.07 -0.51 Q -0.28 -0.47 -0.44 -0.37 Z', s.suit2, null);
    // A curve at the chest and waist: a woman rider
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 0.014;
    ctx.beginPath();
    ctx.moveTo(-0.24, -0.38);
    ctx.quadraticCurveTo(-0.05, -0.44, 0.08, -0.5);
    ctx.stroke();
  } else {
    // Jersey panels and a number on the back
    fill(ctx, 'M -0.3 -0.6 Q -0.3 -0.48 -0.32 -0.43 L -0.08 -0.43 Q -0.02 -0.52 0.0 -0.6 Z', s.suit2, null);
    fill(ctx, 'M -0.33 -0.68 L 0.06 -0.7 L 0.04 -0.64 L -0.33 -0.62 Z', s.stripe, null);
  }

  // Arm: upper arm, forearm, glove
  limb(ctx, [p.shoulder, p.elbow], race ? 0.095 : 0.1, s.suit);
  limb(ctx, [p.elbow, p.hand], race ? 0.085 : 0.09, s.suit);
  limb(ctx, [[p.shoulder[0] + 0.02, p.shoulder[1] - 0.02], [p.elbow[0], p.elbow[1] - 0.03]], 0.018, s.stripe, null);
  disc(ctx, p.hand[0], p.hand[1], 0.05, s.gloves, OUT, 0.012);

  // Hair: a ponytail out of the back of the helmet, blowing back in the wind
  if (s.woman) {
    const [hx, hy] = p.head;
    const tail = `M ${hx - 0.09} ${hy + 0.0} Q ${hx - 0.22} ${hy - 0.11} ${hx - 0.36} ${hy - 0.1} Q ${hx - 0.48} ${hy - 0.1} ${hx - 0.6} ${hy - 0.19} Q ${hx - 0.52} ${hy - 0.06} ${hx - 0.37} ${hy - 0.04} Q ${hx - 0.22} ${hy - 0.02} ${hx - 0.07} ${hy + 0.08} Z`;
    fill(ctx, tail, vgrad(ctx, hy - 0.19, hy + 0.08, [shade(s.hair, 0.35), s.hair]), OUT, 0.014);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 0.009;
    ctx.beginPath();
    ctx.moveTo(hx - 0.13, hy - 0.01);
    ctx.quadraticCurveTo(hx - 0.3, hy - 0.08, hx - 0.47, hy - 0.1);
    ctx.moveTo(hx - 0.16, hy + 0.03);
    ctx.quadraticCurveTo(hx - 0.32, hy - 0.04, hx - 0.5, hy - 0.08);
    ctx.stroke();
    // Hair tie
    limb(ctx, [[hx - 0.15, hy - 0.06], [hx - 0.13, hy + 0.04]], 0.024, s.stripe, OUT);
  }

  drawHelmet(ctx, p.head, p.headR, s, race);
}

function drawHelmet(ctx: CanvasRenderingContext2D, [hx, hy]: Pt, r: number, s: BikeBodyDef['rider'], race: boolean): void {
  // Neck
  limb(ctx, [[hx - 0.05, hy + 0.1], [hx - 0.02, hy + 0.04]], 0.07, '#2a2e35');
  // Shell, with a chin bar pointing forward
  const shell = race
    ? `M ${hx - r} ${hy + 0.02} Q ${hx - r} ${hy - r * 1.05} ${hx + r * 0.2} ${hy - r} Q ${hx + r * 1.15} ${hy - r * 0.7} ${hx + r * 1.12} ${hy + r * 0.25} Q ${hx + r * 1.0} ${hy + r * 0.85} ${hx + r * 0.2} ${hy + r * 0.85} Q ${hx - r * 0.85} ${hy + r * 0.8} ${hx - r} ${hy + 0.02} Z`
    : `M ${hx - r} ${hy + 0.01} Q ${hx - r} ${hy - r * 1.05} ${hx + r * 0.1} ${hy - r} Q ${hx + r} ${hy - r * 0.8} ${hx + r * 1.05} ${hy + r * 0.05} L ${hx + r * 1.45} ${hy + r * 0.62} Q ${hx + r * 1.2} ${hy + r * 0.95} ${hx + r * 0.6} ${hy + r * 0.85} Q ${hx - r * 0.8} ${hy + r * 0.85} ${hx - r} ${hy + 0.01} Z`;
  fill(ctx, shell, vgrad(ctx, hy - r, hy + r, [shade(s.helmet, 0.3), s.helmet, shade(s.helmet, -0.25)]), OUT, 0.018);
  // Stripe over the top
  ctx.save();
  ctx.clip(new Path2D(shell));
  ctx.strokeStyle = s.helmet2;
  ctx.lineWidth = r * 0.32;
  ctx.beginPath();
  ctx.arc(hx - r * 0.1, hy + r * 0.25, r * 0.95, Math.PI * 1.05, Math.PI * 1.75);
  ctx.stroke();
  ctx.restore();
  if (race) {
    // Big tinted visor and a little spoiler at the back
    fill(ctx, `M ${hx + r * 0.05} ${hy - r * 0.38} Q ${hx + r * 0.9} ${hy - r * 0.5} ${hx + r * 1.1} ${hy + r * 0.1} L ${hx + r * 0.95} ${hy + r * 0.3} Q ${hx + r * 0.45} ${hy + r * 0.12} ${hx + r * 0.05} ${hy + r * 0.05} Z`, vgrad(ctx, hy - r * 0.5, hy + r * 0.3, ['#6d8fb3', s.visor]), OUT, 0.012);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 0.01;
    ctx.beginPath();
    ctx.moveTo(hx + r * 0.25, hy - r * 0.3);
    ctx.quadraticCurveTo(hx + r * 0.7, hy - r * 0.36, hx + r * 0.88, hy - r * 0.1);
    ctx.stroke();
    fill(ctx, `M ${hx - r * 0.95} ${hy - r * 0.35} L ${hx - r * 1.3} ${hy - r * 0.48} L ${hx - r * 1.25} ${hy - r * 0.22} Z`, s.helmet2, OUT, 0.01);
  } else {
    // Goggles in the eye port, peak over the top
    fill(ctx, `M ${hx + r * 0.2} ${hy - r * 0.28} L ${hx + r * 1.05} ${hy - r * 0.24} L ${hx + r * 1.02} ${hy + r * 0.2} L ${hx + r * 0.25} ${hy + r * 0.16} Z`, '#2a2f38', OUT, 0.012);
    fill(ctx, `M ${hx + r * 0.42} ${hy - r * 0.16} L ${hx + r * 0.98} ${hy - r * 0.13} L ${hx + r * 0.96} ${hy + r * 0.1} L ${hx + r * 0.44} ${hy + r * 0.07} Z`, vgrad(ctx, hy - r * 0.2, hy + r * 0.1, ['#ffcf6b', '#e0702a']), null);
    limb(ctx, [[hx - r * 0.2, hy - r * 0.08], [hx + r * 0.22, hy - r * 0.04]], 0.025, s.helmet2, null);
    fill(ctx, `M ${hx - r * 0.2} ${hy - r * 0.95} Q ${hx + r * 0.9} ${hy - r * 1.15} ${hx + r * 1.65} ${hy - r * 0.62} L ${hx + r * 1.5} ${hy - r * 0.45} Q ${hx + r * 0.8} ${hy - r * 0.75} ${hx - r * 0.1} ${hy - r * 0.72} Z`, s.helmet2, OUT, 0.012);
  }
  // Shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(hx - r * 0.35, hy - r * 0.55, r * 0.28, r * 0.12, -0.5, 0, TAU);
  ctx.fill();
}

/** The bike's body and its rider (everything that moves with the frame). */
export function drawBikeBody(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (def.bike.type === 'trail') drawTrail(ctx, def);
  else drawRace(ctx, def);
  drawRider(ctx, def);
}
