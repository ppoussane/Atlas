import { drawBikeBody, drawBikeLinks, drawBikeWheel } from './bikeDraw';
import type { CarBodyDef, LampKind, Path, RimKind, VehicleBody } from './carData';
import type { FinishId } from './paints';

// Pure Canvas 2D drawing for car bodies and wheels, in meters (no Phaser).
// Used both for the in-game textures and for the garage preview. Motorcycles are drawn in bikeDraw.ts.

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

/**
 * Traces a path through its knots: straight lines between corners, Catmull-Rom curves through smooth knots
 * (see Knot). Starts a new path unless `begin` is false.
 */
export function tracePath(ctx: Ctx, path: Path, closed = true, begin = true): void {
  const n = path.length;
  if (begin) ctx.beginPath();
  if (n === 0) return;
  const at = (i: number) => path[closed ? ((i % n) + n) % n : Math.max(0, Math.min(n - 1, i))];
  const tangent = (i: number): [number, number] => {
    const s = at(i)[2] ?? 0;
    if (!s || (!closed && (i <= 0 || i >= n - 1))) return [0, 0];
    const a = at(i - 1);
    const b = at(i + 1);
    return [((b[0] - a[0]) * s) / 6, ((b[1] - a[1]) * s) / 6];
  };
  ctx.moveTo(path[0][0], path[0][1]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const p = at(i);
    const q = at(i + 1);
    const t0 = tangent(i);
    const t1 = tangent(i + 1);
    if (t0[0] === 0 && t0[1] === 0 && t1[0] === 0 && t1[1] === 0) ctx.lineTo(q[0], q[1]);
    else ctx.bezierCurveTo(p[0] + t0[0], p[1] + t0[1], q[0] - t1[0], q[1] - t1[1], q[0], q[1]);
  }
  if (closed) ctx.closePath();
}

function bounds(path: Path) {
  const xs = path.map((p) => p[0]);
  const ys = path.map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) };
}

function fillPath(ctx: Ctx, path: Path, fill: string | CanvasGradient): void {
  tracePath(ctx, path);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokePath(ctx: Ctx, path: Path, color: string, width: number, closed = false): void {
  tracePath(ctx, path, closed);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function disc(ctx: Ctx, x: number, y: number, r: number, fill: string | CanvasGradient): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = fill;
  ctx.fill();
}

/** A sharp character line: lit along its top, with a soft shadow under it. */
function crease(ctx: Ctx, path: Path): void {
  ctx.save();
  ctx.translate(0, 0.014);
  strokePath(ctx, path, 'rgba(0, 0, 0, 0.16)', 0.032);
  ctx.translate(0, -0.024);
  strokePath(ctx, path, 'rgba(255, 255, 255, 0.34)', 0.02);
  ctx.restore();
}

/** Window glass: dark and tinted, lighter low down, with a reflection streak. */
function glass(ctx: Ctx, path: Path): void {
  const b = bounds(path);
  const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
  g.addColorStop(0, '#1b2636');
  g.addColorStop(1, '#4a6884');
  fillPath(ctx, path, g);
  ctx.save();
  tracePath(ctx, path);
  ctx.clip();
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  ctx.beginPath();
  ctx.moveTo(b.minX + w * 0.12, b.maxY + 0.02);
  ctx.lineTo(b.minX + w * 0.12 + h * 0.5, b.maxY + 0.02);
  ctx.lineTo(b.minX + w * 0.12 + h * 1.6, b.minY - 0.02);
  ctx.lineTo(b.minX + w * 0.12 + h * 1.1, b.minY - 0.02);
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.fill();
  // The sky along the top edge.
  const sky = ctx.createLinearGradient(0, b.minY, 0, b.minY + Math.min(0.12, h * 0.35));
  sky.addColorStop(0, 'rgba(170, 205, 235, 0.32)');
  sky.addColorStop(1, 'rgba(170, 205, 235, 0)');
  ctx.fillStyle = sky;
  ctx.fillRect(b.minX, b.minY, w, h);
  ctx.restore();
}

const LAMP: Record<LampKind, [string, string, string]> = {
  // fill top, fill bottom, edge
  head: ['#f7f9fc', '#c9d3df', '#3c4350'],
  drl: ['#ffffff', '#eef6ff', '#8fa3b8'],
  tail: ['#ff5a4a', '#b5121c', '#4a0c10'],
  amber: ['#ffc25a', '#ff8a1c', '#6b3a08'],
  fog: ['#fbfdff', '#d6dee8', '#3c4350'],
  dark: ['#3a404b', '#1f232a', '#121418'],
  reflector: ['#c42a2a', '#7d1212', '#3a0808'],
};

function lamp(ctx: Ctx, path: Path, kind: LampKind): void {
  const b = bounds(path);
  const [top, bottom, edge] = LAMP[kind];
  const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  fillPath(ctx, path, g);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = edge;
  ctx.stroke();
  if (kind === 'tail' || kind === 'head') {
    // A gloss highlight along the top of the lens.
    ctx.save();
    tracePath(ctx, path);
    ctx.clip();
    ctx.fillStyle = kind === 'tail' ? 'rgba(255, 210, 200, 0.45)' : 'rgba(255, 255, 255, 0.7)';
    ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, Math.min(0.03, (b.maxY - b.minY) * 0.3));
    ctx.restore();
  }
}

/** The arch opening around a wheel centred on (0, 0). */
function archShape(ctx: Ctx, def: CarBodyDef, x: number, y: number): void {
  const p = def.style.arch?.path;
  if (!p) {
    ctx.beginPath();
    ctx.arc(x, y, def.archRadius, 0, TAU);
    return;
  }
  tracePath(
    ctx,
    p.map(([px, py, s]) => [px + x, py + y, s]),
  );
}

type Bounds = ReturnType<typeof bounds>;

/** Seeded random numbers (mulberry32), so a paint job's flakes are the same every time it's drawn. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How strongly the body's shine paths catch the light, by finish. */
const SHINE: Record<FinishId, number> = { gloss: 0.16, metallic: 0.2, pearl: 0.2, matte: 0.03, candy: 0.26, chrome: 0.34 };

/** The body's paint: light along the shoulders, darker low down. Chrome mirrors the sky, the horizon and the ground. */
function bodyPaint(ctx: Ctx, paint: CarBodyDef['paint'], finish: FinishId, b: Bounds): CanvasGradient {
  const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
  const stops: [number, string][] =
    finish === 'chrome'
      ? [
          [0, paint.light],
          [0.42, paint.base],
          [0.47, paint.light],
          [0.5, paint.dark],
          [0.78, paint.base],
          [1, paint.dark],
        ]
      : finish === 'matte'
        ? [
            [0, paint.light],
            [0.5, paint.base],
            [1, paint.dark],
          ]
        : [
            [0, paint.light],
            [0.4, paint.base],
            [1, paint.dark],
          ];
  for (const [at, color] of stops) g.addColorStop(at, color);
  return g;
}

/** What makes a finish look like itself, drawn over the paint (clipped to the body, under the glass). */
function finishLayer(ctx: Ctx, finish: FinishId, b: Bounds): void {
  const w = b.maxX - b.minX;
  const h = b.maxY - b.minY;
  ctx.save();
  switch (finish) {
    case 'metallic': {
      // Flakes: tiny bright and dark specks all over.
      const rnd = seeded(7);
      const n = Math.round(w * h * 420);
      ctx.fillStyle = '#ffffff';
      for (let i = 0; i < n; i++) {
        ctx.globalAlpha = 0.1 + rnd() * 0.26;
        const size = 0.007 + rnd() * 0.008;
        ctx.fillRect(b.minX + rnd() * w, b.minY + rnd() * h, size, size);
      }
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = 0.08;
      for (let i = 0; i < n / 3; i++) ctx.fillRect(b.minX + rnd() * w, b.minY + rnd() * h, 0.009, 0.009);
      // And a soft sheen where the flakes catch the light.
      ctx.globalAlpha = 1;
      const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
      g.addColorStop(0.15, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.32, 'rgba(255, 255, 255, 0.14)');
      g.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(b.minX, b.minY, w, h);
      break;
    }
    case 'pearl': {
      // A sheen that shifts from pink through white to blue and green along the body.
      const g = ctx.createLinearGradient(b.minX, b.minY, b.maxX, b.maxY);
      g.addColorStop(0, 'rgba(255, 196, 238, 0.24)');
      g.addColorStop(0.35, 'rgba(255, 255, 255, 0.08)');
      g.addColorStop(0.65, 'rgba(160, 220, 255, 0.22)');
      g.addColorStop(1, 'rgba(190, 255, 214, 0.16)');
      ctx.fillStyle = g;
      ctx.fillRect(b.minX, b.minY, w, h);
      break;
    }
    case 'candy': {
      // Deep colour: a bright streak along the shoulders, and it darkens low down.
      const g = ctx.createLinearGradient(0, b.minY, 0, b.maxY);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.27, 'rgba(255, 255, 255, 0.34)');
      g.addColorStop(0.36, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.72, 'rgba(0, 0, 0, 0)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
      ctx.fillStyle = g;
      ctx.fillRect(b.minX, b.minY, w, h);
      break;
    }
    case 'chrome': {
      // Slanted reflections across the mirror.
      for (const [at, width, alpha] of [
        [0.14, 0.1, 0.42],
        [0.3, 0.035, 0.5],
        [0.58, 0.15, 0.36],
        [0.8, 0.05, 0.5],
      ] as const) {
        const x = b.minX + at * w;
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(x, b.maxY);
        ctx.lineTo(x + h * 0.7, b.minY);
        ctx.lineTo(x + h * 0.7 + width * w, b.minY);
        ctx.lineTo(x + width * w, b.maxY);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'matte': {
      // A fine grain where gloss would shine.
      const rnd = seeded(11);
      const n = Math.round(w * h * 900);
      ctx.fillStyle = '#000000';
      ctx.globalAlpha = 0.07;
      for (let i = 0; i < n; i++) ctx.fillRect(b.minX + rnd() * w, b.minY + rnd() * h, 0.011, 0.011);
      break;
    }
    default:
      break;
  }
  ctx.restore();
}

/** The painted body with its wheel arches cut out. Draw on its own canvas (arches use destination-out). */
export function drawBody(ctx: Ctx, def: CarBodyDef): void {
  const st = def.style;
  const { paint } = def;
  const finish = def.finish ?? 'gloss';
  const outline = () => tracePath(ctx, st.outline);
  const ob = bounds(st.outline);
  const wheels = [def.wheelRear, def.wheelFront];
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  outline();
  ctx.fillStyle = bodyPaint(ctx, paint, finish, ob);
  ctx.fill();

  ctx.save();
  outline();
  ctx.clip();

  if (st.roof) fillPath(ctx, st.roof.path, st.roof.color);
  for (const p of st.shade ?? []) fillPath(ctx, p, 'rgba(12, 18, 30, 0.14)');
  for (const p of st.shine ?? []) fillPath(ctx, p, `rgba(255, 255, 255, ${SHINE[finish]})`);
  finishLayer(ctx, finish, ob);
  for (const p of st.creases) crease(ctx, p);

  // Black plastic: sills and bumper corners, and cladding round the arches.
  for (const p of st.trims ?? []) {
    fillPath(ctx, p, '#2b2f36');
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.stroke();
  }
  const clad = st.arch?.cladding;
  if (clad) {
    for (const w of wheels) {
      archShape(ctx, def, w.x, w.y);
      ctx.lineWidth = clad * 2;
      ctx.strokeStyle = '#2b2f36';
      ctx.stroke();
    }
  }

  // The glasshouse: a strip round it, its black frames and pillars, then the glass.
  if (st.dloTrim) for (const p of st.dlo) strokePath(ctx, p, st.dloTrim, 0.06, true);
  for (const p of st.dlo) fillPath(ctx, p, '#15181e');
  for (const p of st.glass) glass(ctx, p);

  for (const p of st.seams) strokePath(ctx, p, 'rgba(30, 18, 16, 0.5)', 0.016);
  if (st.fuelDoor) strokePath(ctx, st.fuelDoor, 'rgba(30, 18, 16, 0.45)', 0.014, true);

  for (const p of st.openings ?? []) {
    fillPath(ctx, p, '#1a1d23');
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = '#0d0f12';
    ctx.stroke();
  }
  for (const p of st.chrome ?? []) {
    strokePath(ctx, p, '#7e8794', 0.034);
    strokePath(ctx, p, '#eef2f6', 0.02);
  }

  for (const [hx, hy, hw] of st.handles) {
    ctx.beginPath();
    ctx.ellipse(hx + hw / 2, hy + 0.012, hw * 0.42, 0.034, 0, 0, TAU);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(hx, hy - 0.022, hw, 0.044, 0.022);
    ctx.fillStyle = st.handleColor ?? paint.base;
    ctx.fill();
    ctx.lineWidth = 0.012;
    ctx.strokeStyle = 'rgba(20, 14, 12, 0.55)';
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillRect(hx + 0.03, hy - 0.016, hw - 0.06, 0.01);
  }

  for (const l of st.lamps) lamp(ctx, l.path, l.kind);

  if (st.roundLight) {
    const [rx, ry, rr] = st.roundLight;
    disc(ctx, rx, ry, rr + 0.025, '#2b2f36');
    const lg = ctx.createRadialGradient(rx - rr * 0.3, ry - rr * 0.3, 0, rx, ry, rr);
    lg.addColorStop(0, '#ffffff');
    lg.addColorStop(1, '#ffd966');
    disc(ctx, rx, ry, rr, '#d9dee5');
    disc(ctx, rx, ry, rr * 0.78, lg);
  }

  for (const [hx, hy] of st.hinges ?? []) {
    ctx.beginPath();
    ctx.roundRect(hx - 0.05, hy - 0.06, 0.1, 0.12, 0.02);
    ctx.fillStyle = paint.dark;
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillRect(hx - 0.03, hy - 0.04, 0.02, 0.08);
  }
  ctx.restore();

  if (st.wingLamp) {
    const [wx, wy] = st.wingLamp;
    ctx.beginPath();
    ctx.roundRect(wx - 0.09, wy - 0.07, 0.18, 0.08, 0.03);
    ctx.fillStyle = '#ffae3d';
    ctx.fill();
    ctx.lineWidth = 0.015;
    ctx.strokeStyle = '#3a2a10';
    ctx.stroke();
  }

  if (st.spoiler) {
    fillPath(ctx, st.spoiler, paint.dark);
    ctx.lineWidth = 0.022;
    ctx.strokeStyle = '#1f1414';
    ctx.stroke();
  }

  if (st.roofRails) {
    const { path, color = '#2a2e35' } = st.roofRails;
    const first = path[0];
    const last = path[path.length - 1];
    ctx.fillStyle = color;
    for (const [fx, fy] of [first, last]) {
      ctx.beginPath();
      ctx.roundRect(fx - 0.05, fy - 0.02, 0.1, 0.09, 0.02);
      ctx.fill();
    }
    strokePath(ctx, path, color, 0.055);
    ctx.save();
    ctx.translate(0, -0.014);
    strokePath(ctx, path, 'rgba(255, 255, 255, 0.28)', 0.012);
    ctx.restore();
  }

  // The door mirror stands out over the window line.
  const m = st.mirror;
  if (m.stalk) {
    fillPath(ctx, m.stalk, '#20242b');
    ctx.lineWidth = 0.014;
    ctx.strokeStyle = '#0f1114';
    ctx.stroke();
  }
  const mb = bounds(m.head);
  const mg = ctx.createLinearGradient(0, mb.minY, 0, mb.maxY);
  mg.addColorStop(0, m.color ? m.color : paint.light);
  mg.addColorStop(1, m.color ? m.color : paint.base);
  fillPath(ctx, m.head, mg);
  ctx.lineWidth = 0.018;
  ctx.strokeStyle = '#1f1716';
  ctx.stroke();

  // Outline
  outline();
  ctx.lineWidth = 0.045;
  ctx.strokeStyle = '#2a1614';
  ctx.stroke();

  // Cut the wheel arches out, then trim their edges.
  ctx.globalCompositeOperation = 'destination-out';
  for (const w of wheels) {
    archShape(ctx, def, w.x, w.y);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
  ctx.save();
  outline();
  ctx.clip();
  for (const w of wheels) {
    archShape(ctx, def, w.x, w.y);
    ctx.lineWidth = 0.05;
    ctx.strokeStyle = clad ? '#1d2026' : '#2b2f36';
    ctx.stroke();
    archShape(ctx, def, w.x, w.y);
    ctx.lineWidth = 0.016;
    ctx.strokeStyle = '#101216';
    ctx.stroke();
  }
  ctx.restore();

  // Extras that sit outside the body outline.
  if (st.sideStep) {
    const [x0, x1, y] = st.sideStep;
    ctx.beginPath();
    ctx.roundRect(x0, y, x1 - x0, 0.07, 0.03);
    ctx.fillStyle = '#2b2f36';
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.fillRect(x0 + 0.04, y + 0.012, x1 - x0 - 0.08, 0.015);
  }
  if (st.spare) {
    const { x, y, r, cover } = st.spare;
    disc(ctx, x, y, r, '#25272d');
    const cg = ctx.createLinearGradient(x, y - r, x, y + r);
    cg.addColorStop(0, '#ffffff');
    cg.addColorStop(0.35, cover);
    cg.addColorStop(1, '#5d636c');
    disc(ctx, x, y, r * 0.93, cg);
    ctx.beginPath();
    ctx.arc(x, y, r * 0.93, 0, TAU);
    ctx.lineWidth = 0.02;
    ctx.strokeStyle = '#1b1d22';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.62, 0, TAU);
    ctx.lineWidth = 0.03;
    ctx.strokeStyle = 'rgba(30, 34, 40, 0.55)';
    ctx.stroke();
  }
}

/**
 * Dark inner arches and underbody, drawn behind the wheels. Everything stays inside the body outline:
 * the arches are bigger than the tyres, so unclipped they showed as dark rings below the car.
 */
export function drawUnder(ctx: Ctx, def: CarBodyDef): void {
  ctx.save();
  tracePath(ctx, def.style.outline);
  ctx.fillStyle = '#17191e';
  ctx.fill();
  ctx.clip();
  for (const w of [def.wheelRear, def.wheelFront]) {
    const g = ctx.createRadialGradient(w.x, w.y, 0.05, w.x, w.y, def.archRadius);
    g.addColorStop(0, '#050506');
    g.addColorStop(1, '#2a2d33');
    archShape(ctx, def, w.x, w.y);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.restore();
}

/** Cuts the spaces between a rim's spokes, for a rim of radius rr. */
function spokeGaps(ctx: Ctx, rr: number, rim: RimKind): void {
  const sector = (a: number, half: number, r0: number, r1: number, inner = half * 0.8) => {
    ctx.beginPath();
    ctx.arc(0, 0, rr * r1, a - half, a + half);
    ctx.arc(0, 0, rr * r0, a + inner, a - inner, true);
    ctx.closePath();
    ctx.fill();
  };
  switch (rim) {
    case 'multi':
      for (let k = 0; k < 10; k++) sector((k / 10) * TAU + Math.PI / 10, 0.17, 0.4, 0.88, 0.12);
      break;
    case 'twin':
      // Five pairs of spokes: a big gap between pairs, a thin slot inside each pair.
      for (let k = 0; k < 5; k++) sector((k / 5) * TAU + Math.PI / 5, 0.42, 0.38, 0.88, 0.3);
      for (let k = 0; k < 5; k++) sector((k / 5) * TAU, 0.04, 0.5, 0.82, 0.03);
      break;
    case 'six':
      for (let k = 0; k < 6; k++) sector((k / 6) * TAU + Math.PI / 6, 0.33, 0.4, 0.86, 0.22);
      break;
    case 'ten':
      for (let k = 0; k < 10; k++) sector((k / 10) * TAU + Math.PI / 10, 0.2, 0.42, 0.88, 0.1);
      break;
    case 'y':
      // Five spokes that fork near the rim.
      for (let k = 0; k < 5; k++) sector((k / 5) * TAU + Math.PI / 5, 0.36, 0.36, 0.88, 0.26);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * TAU;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * rr * 0.56, Math.sin(a) * rr * 0.56);
        ctx.arc(0, 0, rr * 0.86, a - 0.13, a + 0.13);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case 'mesh':
      for (let k = 0; k < 10; k++) sector((k / 10) * TAU + Math.PI / 10, 0.13, 0.62, 0.88, 0.09);
      for (let k = 0; k < 10; k++) sector((k / 10) * TAU, 0.11, 0.36, 0.6, 0.06);
      break;
    default:
      for (let k = 0; k < 5; k++) sector((k / 5) * TAU + Math.PI / 5, 0.36, 0.36, 0.86, 0.3);
  }
}

/** A car wheel centred on (0, 0). `rim` picks the spoke design; `rimSize` is the rim's share of the radius. */
export function drawWheel(ctx: Ctx, r: number, accent: string, rim: RimKind = 'five', rimColor?: string, rimSize = 0.62): void {
  disc(ctx, 0, 0, r, '#25272d');

  // Tread blocks
  ctx.fillStyle = '#383b43';
  const blocks = Math.round(r * 41);
  for (let i = 0; i < blocks; i++) {
    ctx.save();
    ctx.rotate((i / blocks) * TAU);
    ctx.beginPath();
    ctx.roundRect(-0.035, -r + 0.012, 0.07, 0.05, 0.012);
    ctx.fill();
    ctx.restore();
  }

  // Sidewall
  const rr = r * rimSize;
  disc(ctx, 0, 0, Math.max(rr + 0.02, r - 0.065), '#2f3239');
  ctx.beginPath();
  ctx.arc(0, 0, (rr + r - 0.065) / 2, Math.PI * 1.05, Math.PI * 1.65);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx.lineWidth = 0.025;
  ctx.stroke();

  // Rim
  ctx.beginPath();
  ctx.arc(0, 0, rr, 0, TAU);
  const g = ctx.createLinearGradient(-rr, -rr, rr, rr);
  if (rimColor) {
    g.addColorStop(0, '#8a919b');
    g.addColorStop(0.5, rimColor);
    g.addColorStop(1, rimColor);
  } else {
    g.addColorStop(0, '#f4f6f9');
    g.addColorStop(1, '#8b939e');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, rr - 0.008, 0, TAU);
  ctx.lineWidth = 0.014;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.stroke();

  // Spoke gaps (they show the wheel turning)
  ctx.fillStyle = '#23262c';
  spokeGaps(ctx, rr, rim);

  // Hub, nuts and a plain centre cap
  disc(ctx, 0, 0, rr * 0.27, rimColor ? '#3a3f47' : '#d3d8de');
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * TAU;
    disc(ctx, Math.cos(a) * rr * 0.18, Math.sin(a) * rr * 0.18, rr * 0.045, '#7d8590');
  }
  disc(ctx, 0, 0, rr * 0.09, accent);

  ctx.beginPath();
  ctx.arc(0, 0, r - 0.008, 0, TAU);
  ctx.lineWidth = 0.02;
  ctx.strokeStyle = '#111215';
  ctx.stroke();
}

/** Draws a car's wheel the way the game does (its rim design, colour and size). */
export function drawCarWheel(ctx: Ctx, def: CarBodyDef): void {
  const st = def.style;
  drawWheel(ctx, def.wheelRadius, '#2a2e35', st.rim, st.rimColor, st.rimSize);
}

/**
 * Draws a whole vehicle standing on the ground into a W x H canvas (garage preview).
 * All vehicles use the same scale, so bigger ones really look bigger.
 */
export function drawCarPreview(ctx: Ctx, def: VehicleBody, W: number, H: number): void {
  const s = Math.min(W / 6.4, H / 3.2) * (def.kind === 'bike' ? 1.45 : 1);
  const groundY = H * 0.84;
  const { left, right } = def.art;
  const ox = W / 2 - ((left + right) / 2) * s;
  const oy = groundY - (def.wheelRear.y + def.wheelRadius) * s;

  ctx.save();
  ctx.fillStyle = 'rgba(20, 40, 70, 0.22)';
  ctx.beginPath();
  ctx.ellipse(W / 2, groundY, (right - left) * s * 0.47, s * 0.13, 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  if (def.kind === 'bike') {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);
    for (const w of [def.wheelRear, def.wheelFront]) {
      ctx.save();
      ctx.translate(w.x, w.y);
      drawBikeWheel(ctx, def);
      ctx.restore();
    }
    drawBikeLinks(ctx, def);
    drawBikeBody(ctx, def);
    ctx.restore();
    return;
  }

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(s, s);
  drawUnder(ctx, def);
  for (const w of [def.wheelRear, def.wheelFront]) {
    ctx.save();
    ctx.translate(w.x, w.y);
    drawCarWheel(ctx, def);
    ctx.restore();
  }
  ctx.restore();

  // The body cuts its arches with destination-out, so give it its own layer.
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const lctx = layer.getContext('2d');
  if (!lctx) return;
  lctx.translate(ox, oy);
  lctx.scale(s, s);
  drawBody(lctx, def);
  ctx.drawImage(layer, 0, 0);
}
