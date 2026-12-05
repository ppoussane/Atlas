import type { BikeBodyDef, Pt } from './carData';

// Canvas 2D drawing for the motorcycles and their riders, in meters (y down, bike facing right), like carDraw.ts.
// A bike is drawn in four pieces so its suspension can move: the body (frame, engine, plastics or fairing, and
// the rider), two wheels, the swingarm (pivot to rear axle) and the lower fork tubes (sliding into the upper ones).
// The coordinates below follow the TRAIL, RACE and STREET frames in models/bikes.ts.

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
  if (def.bike.type === 'street') {
    streetWheel(ctx, def);
    return;
  }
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
  if (def.bike.type === 'street') {
    streetSwingarm(ctx, def, len);
    return;
  }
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
  if (def.bike.type === 'street') {
    streetForkLower(ctx, def, len);
    return;
  }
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

// ----------------------------------------------------------------- street bike

// The street bike is the CG125: steel tube frame, the air-cooled single hanging under it, a teardrop tank, a flat
// bench seat, chrome everywhere else. Its rear shocks reach from the frame to the swingarm, so each is drawn in
// two overlapping halves, the top one on the body and the bottom one on the swingarm, and it shortens as the
// swingarm rises. The front mudguard rides on the fork sliders like the real one.

/** Rear shock eyes at rest (chassis coordinates). */
const SHOCK_TOP: Pt = [-0.47, -0.1];
const SHOCK_BOTTOM: Pt = [-0.53, 0.238];
/**
 * Length of the shock's top half (from the top eye down) and bottom half (from the bottom eye up, as much as
 * the swingarm's texture holds). They overlap at rest and still meet with the bike settled on its springs.
 */
const SHOCK_UPPER = 0.215;
const SHOCK_LOWER = 0.126;
/** Share of the fork under the chrome fork covers (the rest, gaiter and slider, moves with the wheel). */
const COVER = 0.4;
/** Length of the fork slider above the axle; the rubber gaiter runs from its top up under the covers. */
const SLIDER = 0.2;
/** Headlamp centre and lens radius. */
const LAMP: [x: number, y: number, r: number] = [0.475, -0.235, 0.085];
const CHROME = ['#7f8893', '#f5f7fa', '#c6cdd6', '#89929d'];
const ALLOY = ['#8a929d', '#e1e5ea', '#b6bdc7', '#79818c'];
const SKIN = '#d29a74';

/** A straight tube from a to b, shaded across its width (`stops` run from one side to the other). */
function tube(ctx: CanvasRenderingContext2D, [ax, ay]: Pt, [bx, by]: Pt, w: number, stops: string[], edge: string | null = OUT, lw = 0.012): void {
  const len = Math.hypot(bx - ax, by - ay);
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(Math.atan2(by - ay, bx - ax) - Math.PI / 2);
  const g = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  ctx.beginPath();
  ctx.roundRect(-w / 2, 0, w, len, Math.min(w / 2, len / 2) * 0.5);
  ctx.fillStyle = g;
  ctx.fill();
  if (edge) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = edge;
    ctx.stroke();
  }
  ctx.restore();
}

/** A coil spring of `n` turns from a to b. */
function coils(ctx: CanvasRenderingContext2D, [ax, ay]: Pt, [bx, by]: Pt, w: number, n: number, color: string): void {
  const len = Math.hypot(bx - ax, by - ay);
  const ux = (bx - ax) / len;
  const uy = (by - ay) / len;
  const lean = (len / n) * 0.5;
  ctx.lineCap = 'round';
  for (const [lw, c] of [[0.021, OUT], [0.011, color]] as const) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = c;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const cx = ax + (bx - ax) * (i / n);
      const cy = ay + (by - ay) * (i / n);
      ctx.moveTo(cx + uy * w * 0.5 - ux * lean * 0.5, cy - ux * w * 0.5 - uy * lean * 0.5);
      ctx.lineTo(cx - uy * w * 0.5 + ux * lean * 0.5, cy + ux * w * 0.5 + uy * lean * 0.5);
    }
    ctx.stroke();
  }
}

/** Spoked wheel with a chrome rim, a drum-brake hub and a road tyre. */
function streetWheel(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const r = def.wheelRadius;
  const b = def.bike;
  const rim = r * 0.79; // an 18-inch rim
  // Tyre: a ring, so the road shows through the spokes
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.arc(0, 0, rim - 0.02, 0, TAU, true);
  ctx.fillStyle = '#23252b';
  ctx.fill('evenodd');
  // Road tread: fine grooves round the crown, and a shine on the sidewall
  ctx.strokeStyle = '#363940';
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * TAU;
    const c = Math.cos(a);
    const s = Math.sin(a);
    ctx.moveTo(c * (r - 0.005), s * (r - 0.005));
    ctx.lineTo(Math.cos(a + 0.05) * (r - 0.022), Math.sin(a + 0.05) * (r - 0.022));
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.88, Math.PI * 1.1, Math.PI * 1.6);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 0.018;
  ctx.stroke();
  // The far half of the wheel, seen through the spokes
  disc(ctx, 0, 0, rim - 0.02, 'rgba(24, 27, 32, 0.32)');

  // Wire spokes, laced crossing each other, from the hub flange to the rim
  ctx.lineCap = 'round';
  for (const [lw, c] of [[0.011, 'rgba(20, 22, 26, 0.55)'], [0.0058, '#d3d8df']] as const) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = c;
    ctx.beginPath();
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * TAU;
      const to = a + (k % 2 ? 0.46 : -0.46);
      ctx.moveTo(Math.cos(a) * 0.07, Math.sin(a) * 0.07);
      ctx.lineTo(Math.cos(to) * (rim - 0.022), Math.sin(to) * (rim - 0.022));
    }
    ctx.stroke();
  }
  // Chrome rim
  ctx.beginPath();
  ctx.arc(0, 0, rim - 0.008, 0, TAU);
  ctx.lineWidth = 0.028;
  ctx.strokeStyle = b.rim;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rim - 0.021, 0, TAU);
  ctx.lineWidth = 0.004;
  ctx.strokeStyle = 'rgba(30, 34, 40, 0.6)';
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, rim - 0.006, Math.PI * 1.05, Math.PI * 1.55);
  ctx.lineWidth = 0.008;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.stroke();
  // Drum hub: polished alloy, the spoke heads round its flange (the brake plate in its middle doesn't turn,
  // so it's drawn on the fork and the swingarm)
  const g = ctx.createRadialGradient(-0.02, -0.025, 0.01, 0, 0, 0.09);
  g.addColorStop(0, '#eef1f4');
  g.addColorStop(0.7, '#b3bac4');
  g.addColorStop(1, '#7c848f');
  disc(ctx, 0, 0, 0.088, g, OUT, 0.01);
  ctx.fillStyle = '#4b515a';
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * TAU;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 0.078, Math.sin(a) * 0.078, 0.0055, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.006, 0, TAU);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = '#0f1013';
  ctx.stroke();
}

/** The drum brake's backing plate, round the axle: it's held still against the fork or the swingarm. */
function brakePlate(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  const g = ctx.createRadialGradient(x - 0.02, y - 0.02, 0.005, x, y, 0.07);
  g.addColorStop(0, '#e6e9ed');
  g.addColorStop(1, '#8e96a1');
  disc(ctx, x, y, 0.066, g, OUT, 0.01);
  ctx.beginPath();
  ctx.arc(x, y, 0.048, 0, TAU);
  ctx.lineWidth = 0.006;
  ctx.strokeStyle = 'rgba(40, 44, 50, 0.45)';
  ctx.stroke();
}

/** A hexagonal axle nut. */
function nut(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + 0.3;
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fillStyle = '#d9dee5';
  ctx.fill();
  ctx.lineWidth = 0.007;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

/** The street bike's swingarm: a plain steel tube, the bottom half of the shock, the rear brake plate and rod. */
function streetSwingarm(ctx: CanvasRenderingContext2D, def: BikeBodyDef, len: number): void {
  const b = def.bike;
  // Points on the bike at rest, in this frame (pivot at the origin, axle on +x). The arm points backwards, so +y
  // is up.
  const [px, py] = def.pivot;
  const ang = Math.atan2(def.wheelRear.y - py, def.wheelRear.x - px);
  const c = Math.cos(ang);
  const s = Math.sin(ang);
  const local = ([x, y]: Pt): Pt => [(x - px) * c + (y - py) * s, -(x - px) * s + (y - py) * c];

  // Brake rod under the arm, from the brake arm on the hub forward to the pedal
  limb(ctx, [[len - 0.075, -0.098], [0.08, -0.072]], 0.009, '#9aa2ad', OUT);
  // The arm, a little thicker at the pivot
  const t0 = 0.03;
  const t1 = 0.024;
  fill(ctx, `M -0.02 ${-t0} L ${len + 0.03} ${-t1} L ${len + 0.03} ${t1} L -0.02 ${t0} Z`, vgrad(ctx, -t0, t0, [shade(b.frame, -0.3), b.frame, shade(b.frame, 0.4)]), OUT, 0.012);
  disc(ctx, 0, 0, 0.042, b.frame, OUT, 0.01);
  disc(ctx, 0, 0, 0.018, '#c9ced6', OUT, 0.006);

  // Bottom half of the shock: the eye on its lug, the damper body and the lower turns of the spring
  const bot = local(SHOCK_BOTTOM);
  const top = local(SHOCK_TOP);
  const sl = Math.hypot(top[0] - bot[0], top[1] - bot[1]);
  const at = (d: number): Pt => [bot[0] + ((top[0] - bot[0]) * d) / sl, bot[1] + ((top[1] - bot[1]) * d) / sl];
  tube(ctx, at(0), at(SHOCK_LOWER), 0.032, ['#121417', '#3d424a', '#191c20']);
  tube(ctx, at(0.035), at(0.058), 0.06, CHROME, OUT, 0.008);
  coils(ctx, at(0.07), at(SHOCK_LOWER - 0.008), 0.05, 3, '#e6eaef');
  disc(ctx, bot[0], bot[1], 0.024, '#2a2e35', OUT, 0.01);
  disc(ctx, bot[0], bot[1], 0.01, '#c9ced6');

  // Chain adjuster at the end of the arm, then the drum brake plate with its arm and the axle nut
  fill(ctx, `M ${len - 0.07} -0.022 L ${len + 0.035} -0.022 L ${len + 0.035} 0.022 L ${len - 0.07} 0.022 Z`, '#3a3e45', OUT, 0.01);
  brakePlate(ctx, len, 0);
  limb(ctx, [[len - 0.03, -0.035], [len - 0.075, -0.098]], 0.018, '#b9c0c9', OUT);
  nut(ctx, len, 0, 0.022);
}

/** The street bike's lower fork: gaiter and alloy slider, the drum brake plate and the chrome front mudguard. */
function streetForkLower(ctx: CanvasRenderingContext2D, def: BikeBodyDef, len: number): void {
  const r = def.wheelRadius;
  const h = len * LOWER;
  const fk = forkGeometry(def);
  // World angles round the axle are turned by the fork's rake in this frame (+y runs down the fork).
  const rake = Math.atan2(-fk.ux, fk.uy);
  const deg = (a: number) => (a * Math.PI) / 180 - rake;

  // Mudguard hugging the tyre, from behind the fork to the front
  const a0 = deg(-150);
  const a1 = deg(-35);
  const n = 24;
  let d = '';
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    const R = r + 0.024 + 0.018 * Math.sin((Math.PI * i) / n);
    d += `${i ? 'L' : 'M'} ${Math.cos(a) * R} ${Math.sin(a) * R} `;
  }
  for (let i = n; i >= 0; i--) {
    const a = a0 + ((a1 - a0) * i) / n;
    d += `L ${Math.cos(a) * (r + 0.01)} ${Math.sin(a) * (r + 0.01)} `;
  }
  fill(ctx, `${d}Z`, vgrad(ctx, -r - 0.045, -r * 0.2, ['#f7f9fb', '#c3cad3', '#7f8893']), OUT, 0.012);
  ctx.beginPath();
  ctx.arc(0, 0, r + 0.03, a0 + 0.15, a1 - 0.15);
  ctx.lineWidth = 0.007;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  ctx.stroke();
  // Stays from the slider foot up to the mudguard
  for (const a of [deg(-50), deg(-128)]) {
    limb(ctx, [[0, -0.05], [Math.cos(a) * (r + 0.02), Math.sin(a) * (r + 0.02)]], 0.008, '#d9dee5', 'rgba(27, 30, 36, 0.8)');
  }

  // Drum brake plate and its arm
  brakePlate(ctx, 0, 0);
  limb(ctx, [[-0.03, -0.045], [-0.085, -0.075]], 0.018, '#b9c0c9', OUT);

  // Rubber gaiter (its top slides up under the fork covers), then the alloy slider and its axle foot
  const gw = 0.03;
  ctx.fillStyle = '#25282e';
  ctx.fillRect(-gw, -h, gw * 2, h - SLIDER + 0.01);
  for (let y = -h + 0.008; y < -SLIDER; y += 0.017) {
    disc(ctx, -gw, y, 0.009, '#25282e');
    disc(ctx, gw, y, 0.009, '#25282e');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.fillRect(-gw - 0.004, y - 0.002, gw * 2 + 0.008, 0.005);
  }
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 0.01;
  ctx.strokeRect(-gw - 0.009, -h, gw * 2 + 0.018, h - SLIDER);
  const sg = ctx.createLinearGradient(-0.034, 0, 0.034, 0);
  ALLOY.forEach((col, i) => sg.addColorStop(i / (ALLOY.length - 1), col));
  fill(ctx, `M -0.034 ${-SLIDER} L 0.034 ${-SLIDER} L 0.031 0.0 Q 0.03 0.04 0 0.042 Q -0.03 0.04 -0.031 0.0 Z`, sg, OUT, 0.012);
  fill(ctx, `M -0.038 ${-SLIDER - 0.012} L 0.038 ${-SLIDER - 0.012} L 0.038 ${-SLIDER + 0.008} L -0.038 ${-SLIDER + 0.008} Z`, '#1b1e23', OUT, 0.008);
  nut(ctx, 0, 0, 0.02);
}

/** The street bike's upper fork: chrome covers between the yokes, the headlamp on its ears. */
function streetUpperFork(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const fk = forkGeometry(def);
  const [hx, hy] = def.head;
  const at = (t: number): Pt => [hx + fk.ux * fk.len * t, hy + fk.uy * fk.len * t];
  const f = def.bike.fork;
  tube(ctx, at(-0.02), at(COVER), 0.074, [shade(f, -0.38), shade(f, 0.65), f, shade(f, -0.33)]);
  // Top yoke and bottom yoke
  for (const [t, w] of [[0.015, 0.13], [COVER - 0.02, 0.1]]) {
    const [cx, cy] = at(t);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(Math.atan2(-fk.ux, fk.uy));
    ctx.beginPath();
    ctx.roundRect(-w * 0.55, -0.022, w, 0.044, 0.014);
    ctx.fillStyle = '#2a2e35';
    ctx.fill();
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = OUT;
    ctx.stroke();
    ctx.restore();
  }

  // Headlamp: the ear (bracket) from the fork cover, the chrome bucket and the round lens
  const [lx, ly, lr] = LAMP;
  limb(ctx, [at(0.17), [lx - 0.01, ly + 0.005]], 0.03, '#2a2e35');
  const bucket = `M ${lx + 0.05} ${ly - lr} Q ${lx - 0.075} ${ly - lr - 0.006} ${lx - 0.09} ${ly} Q ${lx - 0.075} ${ly + lr + 0.006} ${lx + 0.05} ${ly + lr} Z`;
  fill(ctx, bucket, vgrad(ctx, ly - lr, ly + lr, ['#f7f9fb', '#c6cdd6', '#8e97a2', '#5f6873']), OUT, 0.014);
  ctx.beginPath();
  ctx.ellipse(lx + 0.052, ly, 0.028, lr, 0, 0, TAU);
  ctx.fillStyle = vgrad(ctx, ly - lr, ly + lr, CHROME.slice(1));
  ctx.fill();
  ctx.lineWidth = 0.012;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(lx + 0.058, ly, 0.019, lr - 0.014, 0, 0, TAU);
  ctx.fillStyle = vgrad(ctx, ly - lr, ly + lr, ['#fffdf2', '#fbefc4', '#e7cf86']);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.beginPath();
  ctx.ellipse(lx + 0.058, ly - lr * 0.45, 0.007, lr * 0.22, 0, 0, TAU);
  ctx.fill();
  disc(ctx, lx - 0.01, ly + 0.005, 0.014, '#d9dee5', OUT, 0.007);
  // Indicator on its stalk, below the lamp
  limb(ctx, [at(0.3), [lx - 0.03, ly + lr + 0.03]], 0.014, '#2a2e35', null);
  ctx.beginPath();
  ctx.ellipse(lx - 0.012, ly + lr + 0.034, 0.026, 0.017, 0.15, 0, TAU);
  ctx.fillStyle = '#f2a516';
  ctx.fill();
  ctx.lineWidth = 0.009;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  // Speedometer on the top yoke, facing the rider
  ctx.save();
  ctx.translate(hx + 0.035, hy - 0.06);
  ctx.rotate(-0.55);
  ctx.beginPath();
  ctx.roundRect(-0.045, -0.03, 0.08, 0.06, 0.02);
  ctx.fillStyle = vgrad(ctx, -0.03, 0.03, CHROME.slice(1));
  ctx.fill();
  ctx.lineWidth = 0.01;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.fillStyle = '#1b1e23';
  ctx.fillRect(-0.05, -0.028, 0.016, 0.056);
  ctx.restore();
}

function drawStreet(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const b = def.bike;
  const p = def.paint;
  const [rx, ry] = [def.wheelRear.x, def.wheelRear.y];

  // Rear frame: the rail under the seat and the stay down to the swingarm pivot
  limb(ctx, [[-0.08, -0.135], [-0.7, -0.14]], 0.036, b.frame);
  limb(ctx, [[-0.12, 0.08], [-0.47, -0.1], [-0.6, -0.13]], 0.03, b.frame);

  // Rear mudguard (chrome), round the back of the wheel, the tail lamp on top
  const fender = (r0: number, r1: number) => {
    const a0 = (-98 * Math.PI) / 180;
    const a1 = (-163 * Math.PI) / 180;
    return `M ${rx + Math.cos(a0) * r1} ${ry + Math.sin(a0) * r1} A ${r1} ${r1} 0 0 0 ${rx + Math.cos(a1) * r1} ${ry + Math.sin(a1) * r1} L ${rx + Math.cos(a1) * r0} ${ry + Math.sin(a1) * r0} A ${r0} ${r0} 0 0 1 ${rx + Math.cos(a0) * r0} ${ry + Math.sin(a0) * r0} Z`;
  };
  fill(ctx, fender(0.335, 0.375), vgrad(ctx, ry - 0.38, ry, ['#f7f9fb', '#c3cad3', '#7f8893']), OUT, 0.012);
  // Tail lamp
  fill(ctx, 'M -0.83 -0.035 L -0.93 -0.05 Q -0.955 -0.05 -0.955 -0.025 L -0.95 0.0 Q -0.945 0.015 -0.925 0.012 L -0.84 0.008 Z', '#c8172b', OUT, 0.01);
  fill(ctx, 'M -0.86 -0.03 L -0.925 -0.04 L -0.92 -0.022 L -0.86 -0.016 Z', 'rgba(255, 190, 190, 0.6)', null);

  // Rear shock, top half (the bottom half rides on the swingarm): eye, damper, spring, chrome cap
  const sl = Math.hypot(SHOCK_BOTTOM[0] - SHOCK_TOP[0], SHOCK_BOTTOM[1] - SHOCK_TOP[1]);
  const sh = (d: number): Pt => [SHOCK_TOP[0] + ((SHOCK_BOTTOM[0] - SHOCK_TOP[0]) * d) / sl, SHOCK_TOP[1] + ((SHOCK_BOTTOM[1] - SHOCK_TOP[1]) * d) / sl];
  tube(ctx, sh(0), sh(SHOCK_UPPER), 0.03, ['#121417', '#3d424a', '#191c20']);
  coils(ctx, sh(0.075), sh(SHOCK_UPPER), 0.05, 6, '#e6eaef');
  tube(ctx, sh(-0.01), sh(0.075), 0.058, CHROME);
  disc(ctx, SHOCK_TOP[0], SHOCK_TOP[1], 0.024, '#2a2e35', OUT, 0.01);
  disc(ctx, SHOCK_TOP[0], SHOCK_TOP[1], 0.01, '#c9ced6');

  // Frame: backbone under the tank and down to the pivot, front downtube to the engine
  limb(ctx, [[0.32, -0.25], [0.0, -0.15], [-0.09, -0.13], [-0.1, 0.1]], 0.044, b.frame);
  limb(ctx, [[0.34, -0.22], [0.27, 0.06]], 0.04, b.frame);

  // Engine: crankcase with the round clutch cover, then the finned cylinder leaning forward, head and rocker cover
  fill(ctx, 'M -0.1 0.07 C -0.125 0.2 -0.1 0.33 -0.02 0.375 L 0.17 0.395 Q 0.27 0.39 0.285 0.29 L 0.28 0.12 Q 0.26 0.04 0.17 0.02 L 0.02 0.03 Q -0.07 0.03 -0.1 0.07 Z', vgrad(ctx, 0.02, 0.4, ['#cfd5dc', '#99a1ac', '#5c636d']), OUT, 0.016);
  fill(ctx, 'M -0.06 0.11 Q -0.08 0.27 0.0 0.33 L 0.17 0.35 Q 0.24 0.34 0.245 0.26 L 0.24 0.14 Q 0.22 0.08 0.14 0.075 L 0.0 0.08 Q -0.05 0.085 -0.06 0.11 Z', vgrad(ctx, 0.07, 0.36, ['#e3e7ec', '#b3bbc5', '#838b96']), 'rgba(27, 30, 36, 0.6)', 0.008);
  disc(ctx, 0.04, 0.2, 0.082, vgrad(ctx, 0.12, 0.28, ['#f1f3f6', '#a9b1bb']), 'rgba(27, 30, 36, 0.7)', 0.009);
  disc(ctx, 0.04, 0.2, 0.05, vgrad(ctx, 0.15, 0.25, ['#c9ced6', '#eef1f4']), null);
  disc(ctx, 0.19, 0.27, 0.04, vgrad(ctx, 0.23, 0.31, ['#eef1f4', '#9aa2ad']), 'rgba(27, 30, 36, 0.7)', 0.008);
  disc(ctx, 0.19, 0.27, 0.012, '#6b727c');
  // Cylinder axis: from the crankcase, 15 degrees forward of upright
  const ca = (15 * Math.PI) / 180;
  const ax = Math.sin(ca);
  const ay = -Math.cos(ca);
  const cyl = (s: number, w: number): Pt => [0.15 + ax * s + Math.cos(ca) * w, 0.04 + ay * s + Math.sin(ca) * w];
  const block = [cyl(0, -0.052), cyl(0.18, -0.06), cyl(0.18, 0.064), cyl(0, 0.056)];
  fill(ctx, `M ${block.map(([x, y]) => `${x} ${y}`).join(' L ')} Z`, '#555c66', OUT, 0.012);
  // Fins, wider on the head
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const s = 0.012 + i * 0.0195;
    const head = i > 5;
    const a = cyl(s, head ? -0.08 : -0.072);
    const b2 = cyl(s, head ? 0.086 : 0.078);
    for (const [lw, col] of [[0.017, OUT], [0.009, head ? '#d3d9e0' : '#bcc4cd']] as const) {
      ctx.lineWidth = lw;
      ctx.strokeStyle = col;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b2[0], b2[1]);
      ctx.stroke();
    }
  }
  // Rocker cover on top of the head
  const rk = [cyl(0.175, -0.05), cyl(0.205, -0.035), cyl(0.212, 0.0), cyl(0.205, 0.04), cyl(0.175, 0.055)];
  fill(ctx, `M ${rk.map(([x, y]) => `${x} ${y}`).join(' L ')} Z`, vgrad(ctx, -0.16, -0.12, ['#eef1f4', '#9aa2ad']), OUT, 0.01);
  // Carburettor behind the cylinder, its rubber hose back to the air box
  limb(ctx, [[0.04, -0.05], [-0.06, -0.06], [-0.13, -0.05]], 0.03, '#25282e');
  fill(ctx, 'M 0.0 -0.085 L 0.065 -0.085 L 0.07 -0.02 L 0.0 -0.02 Z', vgrad(ctx, -0.085, -0.02, ['#c9ced6', '#7d8590']), OUT, 0.01);

  // Side cover under the seat, in the paint, with the engine size on it
  fill(ctx, 'M -0.12 -0.125 L -0.44 -0.125 Q -0.46 -0.07 -0.41 -0.03 L -0.25 0.06 Q -0.16 0.085 -0.125 0.02 Z', vgrad(ctx, -0.13, 0.08, [p.light, p.base, p.dark]), OUT, 0.014);
  text(ctx, b.number, -0.266, -0.056, 0.06, 'rgba(20, 22, 26, 0.35)', -0.03);
  text(ctx, b.number, -0.27, -0.06, 0.06, b.stripe, -0.03);

  // Exhaust: the chrome header out of the front of the head, round under the engine, then the long silencer
  // rising past the rear wheel
  const header: Pt[] = [cyl(0.148, 0.07), [0.285, -0.045], [0.302, 0.05], [0.302, 0.245], [0.268, 0.345], [0.17, 0.4], [0.02, 0.41], [-0.1, 0.393], [-0.2, 0.374]];
  limb(ctx, header, 0.036, '#c9d0d8');
  limb(ctx, header.slice(1, 7).map(([x, y]) => [x - 0.006, y - 0.008] as Pt), 0.008, 'rgba(255, 255, 255, 0.75)', null);
  ctx.save();
  ctx.translate(-0.18, 0.372);
  ctx.rotate(Math.atan2(0.285 - 0.372, -0.92 + 0.18));
  // Silencer along +x (pointing back, so +y is up): a cone out of the header, the long body, a tapered end and
  // the tail pipe
  const body = 'M 0 -0.02 L 0.13 -0.045 L 0.62 -0.045 Q 0.7 -0.042 0.74 -0.022 L 0.74 0.022 Q 0.7 0.042 0.62 0.045 L 0.13 0.045 L 0 0.02 Z';
  fill(ctx, body, vgrad(ctx, 0.045, -0.045, ['#7f8893', '#f5f7fa', '#c3cad3', '#6f7782']), OUT, 0.012);
  fill(ctx, 'M 0.74 -0.014 L 0.775 -0.012 L 0.775 0.012 L 0.74 0.014 Z', '#3a3e45', OUT, 0.008);
  // Heat shield over the front of the silencer, with its slots
  fill(ctx, 'M 0.07 0.012 Q 0.08 0.054 0.12 0.054 L 0.3 0.054 Q 0.34 0.054 0.35 0.012 Z', vgrad(ctx, 0.054, 0.012, ['#f5f7fa', '#a9b1bb']), OUT, 0.009);
  ctx.fillStyle = 'rgba(30, 34, 40, 0.5)';
  for (let i = 0; i < 7; i++) ctx.fillRect(0.12 + i * 0.027, 0.02, 0.011, 0.024);
  ctx.restore();

  // Footpeg, brake pedal in front of it, kick-start lever behind
  limb(ctx, [[-0.04, 0.32], [0.13, 0.275]], 0.018, '#9aa2ad');
  fill(ctx, 'M 0.11 0.26 L 0.16 0.255 L 0.165 0.28 L 0.115 0.29 Z', '#2a2e35', OUT, 0.008);
  limb(ctx, [[-0.05, 0.17], [-0.1, 0.09], [-0.15, 0.06]], 0.02, '#c9d0d8');
  limb(ctx, [[-0.14, 0.065], [-0.19, 0.05]], 0.026, '#2a2e35');
  disc(ctx, -0.05, 0.17, 0.02, '#9aa2ad', OUT, 0.008);
  disc(ctx, -0.06, 0.29, 0.03, '#2a2e35', OUT, 0.01);
  disc(ctx, -0.06, 0.29, 0.012, '#4b515a');

  streetUpperFork(ctx, def);

  // Seat: a flat bench with a chrome strip along its base
  fill(ctx, 'M -0.085 -0.215 C -0.12 -0.19 -0.2 -0.178 -0.3 -0.177 C -0.45 -0.177 -0.6 -0.19 -0.7 -0.205 Q -0.745 -0.207 -0.745 -0.165 L -0.725 -0.118 L -0.1 -0.112 Z', vgrad(ctx, -0.21, -0.11, [shade(b.seat, 0.25), b.seat]), OUT, 0.014);
  limb(ctx, [[-0.12, -0.118], [-0.72, -0.124]], 0.01, '#d9dee5', null);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  ctx.moveTo(-0.16, -0.168);
  ctx.quadraticCurveTo(-0.45, -0.168, -0.68, -0.19);
  ctx.stroke();

  // Tank: teardrop, in the paint, with a stripe and the model name; chrome filler cap on top
  const tank = 'M -0.11 -0.17 C -0.135 -0.22 -0.105 -0.255 -0.03 -0.272 C 0.05 -0.31 0.14 -0.352 0.22 -0.354 C 0.265 -0.355 0.292 -0.345 0.296 -0.322 L 0.343 -0.215 Q 0.348 -0.19 0.322 -0.176 C 0.2 -0.15 0.06 -0.14 -0.11 -0.17 Z';
  fill(ctx, tank, vgrad(ctx, -0.355, -0.14, [p.light, p.base, p.base, p.dark]), OUT, 0.016);
  ctx.save();
  ctx.clip(new Path2D(tank));
  fill(ctx, 'M 0.4 -0.262 Q 0.12 -0.272 -0.15 -0.222 L -0.15 -0.197 Q 0.12 -0.245 0.4 -0.234 Z', b.stripe, null);
  fill(ctx, 'M 0.4 -0.225 Q 0.12 -0.237 -0.15 -0.188 L -0.15 -0.18 Q 0.12 -0.228 0.4 -0.217 Z', b.second, null);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.beginPath();
  ctx.ellipse(0.15, -0.325, 0.13, 0.014, -0.15, 0, TAU);
  ctx.fill();
  ctx.restore();
  text(ctx, b.decal, 0.204, -0.296, 0.054, 'rgba(20, 22, 26, 0.35)', -0.1);
  text(ctx, b.decal, 0.2, -0.3, 0.054, b.stripe, -0.1);
  fill(ctx, 'M 0.1 -0.338 L 0.18 -0.353 L 0.183 -0.338 L 0.104 -0.325 Z', '#d9dee5', OUT, 0.008);

  // Rear rack (chrome) over the back of the seat and the mudguard
  limb(ctx, [[-0.56, -0.245], [-0.94, -0.245], [-0.955, -0.21]], 0.016, '#d9dee5');
  limb(ctx, [[-0.6, -0.245], [-0.5, -0.11]], 0.014, '#c9d0d8');
  limb(ctx, [[-0.9, -0.24], [-0.86, -0.05]], 0.014, '#c9d0d8');
  // Rear indicator on its stalk
  limb(ctx, [[-0.74, -0.13], [-0.8, -0.1]], 0.014, '#2a2e35', null);
  ctx.beginPath();
  ctx.ellipse(-0.815, -0.095, 0.025, 0.017, -0.2, 0, TAU);
  ctx.fillStyle = '#f2a516';
  ctx.fill();
  ctx.lineWidth = 0.009;
  ctx.strokeStyle = OUT;
  ctx.stroke();

  // Handlebar: chrome, rising from the top yoke and pulled back, with the grip, the brake lever and the mirror
  const [hx, hy] = def.head;
  limb(ctx, [[hx + 0.005, hy - 0.025], [hx - 0.01, hy - 0.09], [hx - 0.06, hy - 0.115], [hx - 0.13, hy - 0.115]], 0.024, '#d9dee5');
  limb(ctx, [[hx - 0.03, hy - 0.122], [hx - 0.13, hy - 0.1]], 0.008, '#c9d0d8');
  limb(ctx, [[hx - 0.12, hy - 0.115], [hx - 0.185, hy - 0.112]], 0.036, '#25282e');
  limb(ctx, [[hx - 0.03, hy - 0.1], [hx - 0.065, hy - 0.31]], 0.011, '#d9dee5');
  ctx.save();
  ctx.translate(hx - 0.07, hy - 0.35);
  ctx.rotate(-0.12);
  ctx.beginPath();
  ctx.ellipse(0, 0, 0.022, 0.052, 0, 0, TAU);
  ctx.fillStyle = '#1d2026';
  ctx.fill();
  ctx.lineWidth = 0.012;
  ctx.strokeStyle = '#c9d0d8';
  ctx.stroke();
  ctx.restore();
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

/** The street bike's rider sits upright: hands up on the bars, feet on the pegs under him. */
const STREET_POSE: Pose = {
  hip: [-0.3, -0.25],
  knee: [0.07, -0.18],
  ankle: [-0.11, 0.215],
  toe: [0.01, 0.27],
  shoulder: [-0.23, -0.69],
  elbow: [-0.065, -0.53],
  hand: [0.165, -0.47],
  head: [-0.155, -0.868],
  headR: 0.133,
  torso: 'M -0.41 -0.235 C -0.45 -0.42 -0.43 -0.63 -0.355 -0.735 Q -0.26 -0.79 -0.155 -0.74 C -0.11 -0.6 -0.115 -0.42 -0.18 -0.235 Z',
};

const lerpPt = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** An everyday rider: leather jacket, jeans, short boots and an open-face helmet. */
function streetRider(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  const p = STREET_POSE;
  const s = def.rider;

  // Leg in jeans, with the outside seam, and a short boot on the peg
  limb(ctx, [p.hip, p.knee], 0.15, s.suit2);
  limb(ctx, [p.knee, p.ankle], 0.115, s.suit2);
  limb(ctx, [lerpPt(p.hip, p.knee, 0.1), lerpPt(p.hip, p.knee, 0.85)], 0.007, shade(s.suit2, 0.3), null);
  limb(ctx, [lerpPt(p.knee, p.ankle, 0.1), lerpPt(p.knee, p.ankle, 0.7)], 0.007, shade(s.suit2, 0.3), null);
  const bootTop = lerpPt(p.knee, p.ankle, 0.74);
  limb(ctx, [bootTop, p.ankle], 0.122, s.boots);
  limb(ctx, [p.ankle, p.toe], 0.078, s.boots);
  limb(ctx, [[p.ankle[0] - 0.035, p.ankle[1] + 0.05], [p.toe[0] + 0.02, p.toe[1] + 0.035]], 0.016, '#15171b', null);

  // Jacket: waistband, zip and collar
  fill(ctx, p.torso, vgrad(ctx, p.shoulder[1] - 0.1, p.hip[1] + 0.05, [shade(s.suit, 0.18), s.suit, shade(s.suit, -0.22)]), OUT, 0.02);
  ctx.save();
  ctx.clip(new Path2D(p.torso));
  fill(ctx, 'M -0.48 -0.262 L -0.05 -0.266 L -0.05 -0.2 L -0.48 -0.2 Z', shade(s.suit, -0.22), null);
  ctx.restore();
  limb(ctx, [[-0.155, -0.715], [-0.125, -0.5], [-0.185, -0.28]], 0.01, s.stripe, null);
  fill(ctx, 'M -0.33 -0.745 Q -0.25 -0.79 -0.15 -0.745 L -0.13 -0.7 Q -0.23 -0.735 -0.32 -0.705 Z', shade(s.suit, -0.15), OUT, 0.012);

  // Arm in the sleeve, glove on the grip
  limb(ctx, [p.shoulder, p.elbow], 0.1, s.suit);
  limb(ctx, [p.elbow, p.hand], 0.088, s.suit);
  limb(ctx, [lerpPt(p.shoulder, p.elbow, 0.15), lerpPt(p.elbow, p.hand, 0.7)].map(([x, y]) => [x, y - 0.025] as Pt), 0.012, 'rgba(255, 255, 255, 0.16)', null);
  limb(ctx, [lerpPt(p.elbow, p.hand, 0.78), lerpPt(p.elbow, p.hand, 0.86)], 0.094, shade(s.suit, -0.3), null);
  disc(ctx, p.hand[0], p.hand[1], 0.05, s.gloves, OUT, 0.012);

  streetHelmet(ctx, p.head, p.headR, s);
}

/** An open-face helmet: the face shows under a short tinted visor. */
function streetHelmet(ctx: CanvasRenderingContext2D, [hx, hy]: Pt, r: number, s: BikeBodyDef['rider']): void {
  const at = (x: number, y: number) => `${hx + r * x} ${hy + r * y}`;
  // Neck
  limb(ctx, [[hx - 0.035, hy + 0.12], [hx - 0.005, hy + 0.04]], 0.07, shade(SKIN, -0.1));
  // Face: brow, nose, moustache, chin
  const face = `M ${at(0.3, -0.6)} Q ${at(0.95, -0.62)} ${at(1.0, -0.15)} L ${at(1.2, 0.2)} L ${at(1.02, 0.3)} Q ${at(1.05, 0.55)} ${at(0.96, 0.66)} Q ${at(0.9, 0.95)} ${at(0.55, 0.95)} Q ${at(0.2, 0.92)} ${at(0.1, 0.5)} Z`;
  fill(ctx, face, vgrad(ctx, hy - r * 0.6, hy + r, [shade(SKIN, 0.12), SKIN, shade(SKIN, -0.12)]), OUT, 0.012);
  fill(ctx, `M ${at(0.68, 0.36)} Q ${at(0.95, 0.27)} ${at(1.08, 0.4)} Q ${at(0.92, 0.55)} ${at(0.7, 0.5)} Z`, s.hair, null);
  // Shell over the top, back and ears; its front edge runs down the cheek
  const shell = `M ${at(-1, 0.1)} Q ${at(-1.03, -1.05)} ${at(0.15, -1.02)} Q ${at(0.95, -0.9)} ${at(1.02, -0.42)} L ${at(0.48, -0.32)} Q ${at(0.2, 0.2)} ${at(0.34, 0.86)} Q ${at(-0.3, 1.02)} ${at(-0.85, 0.72)} Q ${at(-1.01, 0.46)} ${at(-1, 0.1)} Z`;
  fill(ctx, shell, vgrad(ctx, hy - r, hy + r, [shade(s.helmet, 0.3), s.helmet, shade(s.helmet, -0.25)]), OUT, 0.018);
  ctx.save();
  ctx.clip(new Path2D(shell));
  ctx.strokeStyle = s.helmet2;
  ctx.lineWidth = r * 0.3;
  ctx.beginPath();
  ctx.arc(hx - r * 0.1, hy + r * 0.25, r * 0.95, Math.PI * 1.05, Math.PI * 1.75);
  ctx.stroke();
  ctx.restore();
  // Chin strap
  limb(ctx, [[hx + r * 0.38, hy + r * 0.35], [hx + r * 0.62, hy + r * 0.9]], 0.011, '#1b1e23', null);
  // Short tinted visor over the eyes, on its side snap
  fill(ctx, `M ${at(0.42, -0.54)} Q ${at(1.05, -0.62)} ${at(1.3, -0.3)} Q ${at(1.34, -0.04)} ${at(1.2, 0.1)} Q ${at(0.8, 0.0)} ${at(0.46, 0.0)} Z`, vgrad(ctx, hy - r * 0.6, hy + r * 0.1, ['#8aa4bf', s.visor]), OUT, 0.01);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
  ctx.lineWidth = 0.008;
  ctx.beginPath();
  ctx.moveTo(hx + r * 0.6, hy - r * 0.38);
  ctx.quadraticCurveTo(hx + r * 0.95, hy - r * 0.42, hx + r * 1.12, hy - r * 0.22);
  ctx.stroke();
  disc(ctx, hx + r * 0.42, hy - r * 0.22, 0.015, shade(s.helmet, -0.3), OUT, 0.006);
  // Shine
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(hx - r * 0.35, hy - r * 0.55, r * 0.28, r * 0.12, -0.5, 0, TAU);
  ctx.fill();
}

function drawRider(ctx: CanvasRenderingContext2D, def: BikeBodyDef): void {
  if (def.bike.type === 'street') {
    streetRider(ctx, def);
    return;
  }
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
  const type = def.bike.type;
  if (type === 'trail') drawTrail(ctx, def);
  else if (type === 'street') drawStreet(ctx, def);
  else drawRace(ctx, def);
  drawRider(ctx, def);
}
