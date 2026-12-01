import type { BackdropLayer, LandmarkId } from './theme';

// Landmarks: the famous buildings that tell you which city you're in, drawn into a background layer.
// Each is drawn around its base centre in units of its own height (1 = full height, y up is negative),
// so the backdrop can size it to the layer.

const TAU = Math.PI * 2;
type Ctx = CanvasRenderingContext2D;

function path(ctx: Ctx, d: string, fill: string | CanvasGradient, stroke?: string, lw = 0.004): void {
  const p = new Path2D(d);
  ctx.fillStyle = fill;
  ctx.fill(p);
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = stroke;
    ctx.stroke(p);
  }
}

function vgrad(ctx: Ctx, y0: number, y1: number, stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

function hgrad(ctx: Ctx, x0: number, x1: number, stops: string[]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, 0, x1, 0);
  stops.forEach((c, i) => g.addColorStop(i / (stops.length - 1), c));
  return g;
}

/** A pointed (Persian) arch from (x0, y) to (x1, y), its tip `rise` above the springing line. */
function pointedArch(x0: number, x1: number, y: number, rise: number): string {
  const w = x1 - x0;
  const m = (x0 + x1) / 2;
  return `M ${x0} ${y} C ${x0} ${y - rise * 0.62} ${m - w * 0.18} ${y - rise * 0.92} ${m} ${y - rise} C ${m + w * 0.18} ${y - rise * 0.92} ${x1} ${y - rise * 0.62} ${x1} ${y}`;
}

// ------------------------------------------------------------------ Tehran

/** The Azadi Tower: flared legs, a tall pointed arch, and a lattice crown. Width 1.3, height 1. */
function azadi(ctx: Ctx, light: string, shade: string): void {
  // Plinth
  path(ctx, 'M -0.72 0 L -0.68 -0.035 L 0.68 -0.035 L 0.72 0 Z', '#c9bfae', '#8f8574', 0.003);
  const body =
    'M -0.64 -0.035 C -0.42 -0.08 -0.26 -0.3 -0.22 -0.62 L -0.2 -0.76 C -0.25 -0.8 -0.27 -0.86 -0.24 -0.93 Q -0.12 -1.0 0 -1.0 Q 0.12 -1.0 0.24 -0.93 C 0.27 -0.86 0.25 -0.8 0.2 -0.76 L 0.22 -0.62 C 0.26 -0.3 0.42 -0.08 0.64 -0.035 Z';
  path(ctx, body, hgrad(ctx, -0.64, 0.64, [shade, light, light, shade]), '#8f8574', 0.004);
  ctx.save();
  ctx.clip(new Path2D(body));
  // Turquoise lattice across the crown and down the legs
  ctx.strokeStyle = 'rgba(63, 160, 186, 0.55)';
  ctx.lineWidth = 0.004;
  for (let i = -14; i <= 14; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 0.06 - 0.4, -1.05);
    ctx.lineTo(i * 0.06 + 0.4, -0.25);
    ctx.moveTo(i * 0.06 + 0.4, -1.05);
    ctx.lineTo(i * 0.06 - 0.4, -0.25);
    ctx.stroke();
  }
  // The legs' smooth curved faces
  ctx.strokeStyle = 'rgba(120, 110, 96, 0.35)';
  ctx.lineWidth = 0.005;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 0.5, -0.035);
    ctx.bezierCurveTo(s * 0.32, -0.1, s * 0.22, -0.34, s * 0.19, -0.62);
    ctx.stroke();
  }
  // A band under the crown
  ctx.fillStyle = 'rgba(120, 110, 96, 0.25)';
  ctx.fillRect(-0.3, -0.775, 0.6, 0.022);
  ctx.restore();
  // The great arch: sky shows through it
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  path(ctx, `${pointedArch(-0.17, 0.17, -0.035, 0.53)} L 0.17 -0.035 Z`, '#000');
  ctx.restore();
  ctx.strokeStyle = '#8f8574';
  ctx.lineWidth = 0.005;
  ctx.stroke(new Path2D(pointedArch(-0.17, 0.17, -0.035, 0.53)));
  // The arch's turquoise soffit, seen at its edges
  ctx.strokeStyle = '#3fa0ba';
  ctx.lineWidth = 0.012;
  ctx.stroke(new Path2D(pointedArch(-0.155, 0.155, -0.035, 0.51)));
  // Smaller arch above, with a window
  path(ctx, `${pointedArch(-0.085, 0.085, -0.62, 0.14)} Z`, 'rgba(63, 160, 186, 0.35)', '#8f8574', 0.004);
  path(ctx, `${pointedArch(-0.035, 0.035, -0.64, 0.07)} Z`, '#5b6b7a');
  // Windows up the legs
  ctx.fillStyle = '#5b6b7a';
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      ctx.fillRect(s * (0.3 - k * 0.025) - 0.012, -0.12 - k * 0.12, 0.024, 0.05);
    }
  }
}

/** The Milad Tower: a tall shaft with a many-sided head and an aerial. Width 0.2, height 1. */
function milad(ctx: Ctx, light: string, shade: string): void {
  // Shaft, flaring at the foot
  path(ctx, 'M -0.07 0 C -0.035 -0.05 -0.022 -0.12 -0.022 -0.2 L -0.018 -0.62 L 0.018 -0.62 L 0.022 -0.2 C 0.022 -0.12 0.035 -0.05 0.07 0 Z', hgrad(ctx, -0.07, 0.07, [shade, light, shade]), '#7d8693', 0.003);
  // Lobby building at the foot
  path(ctx, 'M -0.13 0 L -0.12 -0.035 L 0.12 -0.035 L 0.13 0 Z', shade, '#7d8693', 0.003);
  // The head: glass bands between concrete rings
  path(ctx, 'M -0.03 -0.6 L -0.085 -0.635 L -0.095 -0.69 L -0.07 -0.735 L 0.07 -0.735 L 0.095 -0.69 L 0.085 -0.635 L 0.03 -0.6 Z', hgrad(ctx, -0.095, 0.095, [shade, light, shade]), '#7d8693', 0.003);
  ctx.fillStyle = 'rgba(70, 110, 150, 0.7)';
  ctx.fillRect(-0.088, -0.68, 0.176, 0.018);
  ctx.fillRect(-0.07, -0.65, 0.14, 0.01);
  path(ctx, 'M -0.05 -0.735 L -0.03 -0.77 L 0.03 -0.77 L 0.05 -0.735 Z', light, '#7d8693', 0.003);
  // Mast
  path(ctx, 'M -0.012 -0.77 L -0.006 -1.0 L 0.006 -1.0 L 0.012 -0.77 Z', light, '#7d8693', 0.002);
  ctx.fillStyle = '#e0483a';
  ctx.fillRect(-0.006, -0.9, 0.012, 0.015);
  ctx.fillRect(-0.005, -0.995, 0.01, 0.012);
}

// ------------------------------------------------------------------ Rasht

/** Rasht's municipality building: a white two-storey front, tiled roofs, and the clock tower. Width 1.4, height 1. */
function rashtHall(ctx: Ctx, light: string, shade: string): void {
  const roof = '#b85c34';
  const roofDark = '#8a3f22';
  const win = '#4d6a83';
  // Wings: two storeys with a tiled roof
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? -0.7 : 0.14;
    const x1 = s < 0 ? -0.14 : 0.7;
    path(ctx, `M ${x0} 0 L ${x0} -0.38 L ${x1} -0.38 L ${x1} 0 Z`, vgrad(ctx, -0.38, 0, [light, shade]), '#9a8f7e', 0.004);
    path(ctx, `M ${x0 - 0.03} -0.38 L ${x0 + 0.05} -0.47 L ${x1 - 0.05} -0.47 L ${x1 + 0.03} -0.38 Z`, vgrad(ctx, -0.47, -0.38, [roof, roofDark]), '#6e3018', 0.004);
    // Cornice and floor band
    ctx.fillStyle = 'rgba(150, 138, 120, 0.55)';
    ctx.fillRect(x0, -0.39, x1 - x0, 0.016);
    ctx.fillRect(x0, -0.2, x1 - x0, 0.012);
    // Arched windows, two rows
    const n = 5;
    for (let i = 0; i < n; i++) {
      const cx = x0 + ((i + 0.5) * (x1 - x0)) / n;
      for (const [y, h] of [
        [-0.05, 0.1],
        [-0.25, 0.09],
      ]) {
        path(ctx, `M ${cx - 0.025} ${y} L ${cx - 0.025} ${y - h + 0.025} Q ${cx - 0.025} ${y - h} ${cx} ${y - h} Q ${cx + 0.025} ${y - h} ${cx + 0.025} ${y - h + 0.025} L ${cx + 0.025} ${y} Z`, win, '#8c826f', 0.003);
      }
    }
  }
  // Centre block, a little taller, with the doorway
  path(ctx, 'M -0.15 0 L -0.15 -0.44 L 0.15 -0.44 L 0.15 0 Z', vgrad(ctx, -0.44, 0, [light, shade]), '#9a8f7e', 0.004);
  path(ctx, `${pointedArch(-0.05, 0.05, 0, 0.0)} M -0.05 0 L -0.05 -0.1 Q -0.05 -0.15 0 -0.15 Q 0.05 -0.15 0.05 -0.1 L 0.05 0 Z`, '#5a4a3a', '#7a6c58', 0.004);
  ctx.fillStyle = 'rgba(150, 138, 120, 0.55)';
  ctx.fillRect(-0.15, -0.45, 0.3, 0.018);
  for (const cx of [-0.1, 0.1]) {
    path(ctx, `M ${cx - 0.022} -0.24 L ${cx - 0.022} -0.31 Q ${cx} -0.34 ${cx + 0.022} -0.31 L ${cx + 0.022} -0.24 Z`, win, '#8c826f', 0.003);
  }
  // Clock tower
  path(ctx, 'M -0.085 -0.44 L -0.085 -0.74 L 0.085 -0.74 L 0.085 -0.44 Z', hgrad(ctx, -0.085, 0.085, [shade, light, light, shade]), '#9a8f7e', 0.004);
  ctx.fillStyle = 'rgba(150, 138, 120, 0.55)';
  ctx.fillRect(-0.095, -0.745, 0.19, 0.018);
  ctx.fillRect(-0.085, -0.56, 0.17, 0.01);
  path(ctx, 'M -0.03 -0.46 L -0.03 -0.52 Q 0 -0.55 0.03 -0.52 L 0.03 -0.46 Z', win, '#8c826f', 0.003);
  // Clock face
  ctx.beginPath();
  ctx.arc(0, -0.65, 0.052, 0, TAU);
  ctx.fillStyle = '#fbf8ef';
  ctx.fill();
  ctx.lineWidth = 0.007;
  ctx.strokeStyle = '#3c3a36';
  ctx.stroke();
  ctx.lineWidth = 0.005;
  ctx.beginPath();
  ctx.moveTo(0, -0.65);
  ctx.lineTo(0, -0.684);
  ctx.moveTo(0, -0.65);
  ctx.lineTo(0.024, -0.64);
  ctx.stroke();
  // Belfry with arched openings, then the tall slate roof and finial
  path(ctx, 'M -0.07 -0.745 L -0.07 -0.82 L 0.07 -0.82 L 0.07 -0.745 Z', light, '#9a8f7e', 0.004);
  for (const cx of [-0.035, 0, 0.035]) {
    path(ctx, `M ${cx - 0.011} -0.755 L ${cx - 0.011} -0.79 Q ${cx} -0.805 ${cx + 0.011} -0.79 L ${cx + 0.011} -0.755 Z`, '#3e4c58');
  }
  path(ctx, 'M -0.085 -0.82 Q -0.08 -0.88 -0.04 -0.91 Q -0.01 -0.94 0 -0.99 Q 0.01 -0.94 0.04 -0.91 Q 0.08 -0.88 0.085 -0.82 Z', vgrad(ctx, -0.99, -0.82, ['#6f8a8c', '#3f5658']), '#2d3d3f', 0.004);
  ctx.strokeStyle = '#3f4a4c';
  ctx.lineWidth = 0.005;
  ctx.beginPath();
  ctx.moveTo(0, -0.99);
  ctx.lineTo(0, -1.04);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, -1.0, 0.008, 0, TAU);
  ctx.fillStyle = '#d4a63a';
  ctx.fill();
}

// ------------------------------------------------------------------ Isfahan

/** The Si-o-se-pol: a long two-tier arcade on the river, with its reflection. Width 3.6 (or as wide as asked), height 1. */
function sioSePol(ctx: Ctx, light: string, shade: string, water: string, width = 3.6): void {
  const half = width / 2;
  const deckY = -0.62;
  const waterY = -0.16;
  // River
  ctx.fillStyle = vgrad(ctx, waterY, 0.02, [water, '#3f86a8']);
  ctx.fillRect(-half - 0.4, waterY, width + 0.8, 0.18);
  // Bridge body
  const body = `M ${-half} ${waterY} L ${-half} ${deckY - 0.08} L ${half} ${deckY - 0.08} L ${half} ${waterY} Z`;
  ctx.save();
  ctx.beginPath();
  ctx.rect(-half - 1, -2, width + 2, 2 + waterY + 0.001);
  ctx.clip();
  path(ctx, body, vgrad(ctx, deckY, waterY, [light, shade]), '#8a6436', 0.004);
  // Parapet
  ctx.fillStyle = shade;
  ctx.fillRect(-half, deckY - 0.12, width, 0.04);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.fillRect(-half, deckY - 0.12, width, 0.008);
  const n = Math.max(6, Math.round(width / 0.26));
  const span = width / n;
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    const cx = -half + (i + 0.5) * span;
    // Big arch down to the water: the sky and the far bank show through
    path(ctx, `${pointedArch(cx - span * 0.32, cx + span * 0.32, -0.3, 0.16)} L ${cx + span * 0.32} ${waterY + 0.01} L ${cx - span * 0.32} ${waterY + 0.01} Z`, '#000');
  }
  ctx.globalCompositeOperation = 'source-over';
  for (let i = 0; i < n; i++) {
    const cx = -half + (i + 0.5) * span;
    ctx.strokeStyle = 'rgba(110, 76, 38, 0.6)';
    ctx.lineWidth = 0.006;
    ctx.stroke(new Path2D(`${pointedArch(cx - span * 0.32, cx + span * 0.32, -0.3, 0.16)}`));
    // Upper gallery: two small arches per span
    for (const dx of [-0.22, 0.22]) {
      const ax = cx + dx * span;
      path(ctx, `${pointedArch(ax - span * 0.12, ax + span * 0.12, deckY + 0.13, 0.08)} L ${ax + span * 0.12} ${deckY + 0.14} L ${ax - span * 0.12} ${deckY + 0.14} Z`, '#6a4a2a');
    }
    // Pier cutwaters
    const px = -half + i * span;
    if (i > 0) path(ctx, `M ${px - 0.03} ${waterY} L ${px} ${waterY - 0.06} L ${px + 0.03} ${waterY} Z`, shade);
  }
  ctx.restore();
  // Reflection
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = shade;
  for (let i = 0; i < n; i++) {
    const px = -half + i * span;
    ctx.fillRect(px - span * 0.18, waterY + 0.005, span * 0.36, 0.11);
  }
  ctx.fillRect(-half, waterY + 0.005, width, 0.02);
  ctx.restore();
  // Ripples
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 0.006;
  for (let i = 0; i < 24; i++) {
    const x = -half + ((i * 0.37) % 1) * width;
    const y = waterY + 0.03 + ((i * 0.61) % 1) * 0.11;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 0.08, y);
    ctx.stroke();
  }
}

/** Naqsh-e Jahan: the Imam Mosque's turquoise dome and minarets, and the Sheikh Lotfollah's cream dome. Width 1.5, height 1. */
function naqsh(ctx: Ctx, light: string, shade: string): void {
  const tile = '#2f9bb7';
  const tileDark = '#1f6f88';
  // Arcade wall along the square
  path(ctx, 'M -0.75 0 L -0.75 -0.2 L 0.75 -0.2 L 0.75 0 Z', vgrad(ctx, -0.2, 0, [light, shade]), '#8f7a5a', 0.004);
  for (let i = 0; i < 12; i++) {
    const cx = -0.69 + i * 0.125;
    path(ctx, `${pointedArch(cx - 0.035, cx + 0.035, -0.04, 0.1)} L ${cx + 0.035} 0 L ${cx - 0.035} 0 Z`, '#6b5536');
  }
  // Sheikh Lotfollah: cream dome on a drum (left)
  path(ctx, 'M -0.62 -0.2 L -0.62 -0.36 L -0.38 -0.36 L -0.38 -0.2 Z', light, '#8f7a5a', 0.004);
  path(ctx, 'M -0.63 -0.36 C -0.63 -0.56 -0.5 -0.6 -0.5 -0.62 C -0.5 -0.6 -0.37 -0.56 -0.37 -0.36 Z', vgrad(ctx, -0.62, -0.36, ['#f0dcb4', '#cdb084']), '#8f7a5a', 0.004);
  ctx.strokeStyle = 'rgba(60, 120, 140, 0.45)';
  ctx.lineWidth = 0.006;
  ctx.stroke(new Path2D('M -0.6 -0.42 Q -0.5 -0.47 -0.4 -0.42'));
  // Main dome on its drum
  path(ctx, 'M 0.12 -0.2 L 0.12 -0.42 L 0.5 -0.42 L 0.5 -0.2 Z', light, '#8f7a5a', 0.004);
  path(ctx, 'M 0.14 -0.42 L 0.14 -0.5 L 0.48 -0.5 L 0.48 -0.42 Z', vgrad(ctx, -0.5, -0.42, [tile, tileDark]), '#1b5568', 0.004);
  path(ctx, 'M 0.12 -0.5 C 0.08 -0.74 0.24 -0.84 0.31 -0.88 C 0.38 -0.84 0.54 -0.74 0.5 -0.5 Z', vgrad(ctx, -0.88, -0.5, ['#7fd3e2', tile, tileDark]), '#1b5568', 0.005);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 0.005;
  for (const t of [0.2, 0.45, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(0.12 + t * 0.38, -0.5);
    ctx.quadraticCurveTo(0.12 + t * 0.38 - (t - 0.5) * 0.1, -0.74, 0.31, -0.87);
    ctx.stroke();
  }
  ctx.strokeStyle = '#d4a63a';
  ctx.lineWidth = 0.006;
  ctx.beginPath();
  ctx.moveTo(0.31, -0.88);
  ctx.lineTo(0.31, -0.95);
  ctx.stroke();
  // Entrance portal with its tiled arch, between two minarets
  path(ctx, 'M -0.28 0 L -0.28 -0.48 L 0.04 -0.48 L 0.04 0 Z', vgrad(ctx, -0.48, 0, [tile, tileDark]), '#1b5568', 0.004);
  path(ctx, `${pointedArch(-0.21, -0.03, -0.02, 0.36)} L -0.03 0 L -0.21 0 Z`, '#174e60', '#d8c39a', 0.006);
  ctx.fillStyle = 'rgba(255, 230, 170, 0.5)';
  ctx.fillRect(-0.28, -0.48, 0.32, 0.014);
  for (const mx of [-0.25, 0.01]) {
    path(ctx, `M ${mx - 0.02} -0.48 L ${mx - 0.016} -0.86 L ${mx + 0.016} -0.86 L ${mx + 0.02} -0.48 Z`, hgrad(ctx, mx - 0.02, mx + 0.02, [tileDark, tile, tileDark]), '#1b5568', 0.003);
    path(ctx, `M ${mx - 0.03} -0.86 L ${mx - 0.03} -0.875 L ${mx + 0.03} -0.875 L ${mx + 0.03} -0.86 Z`, light, '#8f7a5a', 0.003);
    path(ctx, `M ${mx - 0.018} -0.875 L ${mx - 0.018} -0.92 L ${mx + 0.018} -0.92 L ${mx + 0.018} -0.875 Z`, tile, '#1b5568', 0.003);
    path(ctx, `M ${mx - 0.02} -0.92 Q ${mx} -0.97 ${mx + 0.02} -0.92 Z`, tile, '#1b5568', 0.003);
  }
}

// ------------------------------------------------------------------ Shiraz

/** Persepolis: the terrace and staircase, columns, the Gate of All Nations with its winged bulls, and stone doorways. Width 2, height 1. */
function persepolis(ctx: Ctx, light: string, shade: string): void {
  const edge = '#8a7556';
  // Terrace wall and the double staircase
  path(ctx, 'M -1.0 0 L -1.0 -0.2 L 1.0 -0.2 L 1.0 0 Z', vgrad(ctx, -0.2, 0, [light, shade]), edge, 0.004);
  ctx.strokeStyle = 'rgba(120, 100, 70, 0.35)';
  ctx.lineWidth = 0.004;
  for (let y = -0.17; y < 0; y += 0.05) {
    ctx.beginPath();
    ctx.moveTo(-1.0, y);
    ctx.lineTo(1.0, y);
    ctx.stroke();
  }
  path(ctx, 'M -0.5 0 L -0.3 -0.2 L -0.2 -0.2 L -0.4 0 Z', shade, edge, 0.003);
  path(ctx, 'M -0.1 0 L -0.3 -0.2 L -0.2 -0.2 L 0.0 0 Z', shade, edge, 0.003);
  ctx.strokeStyle = 'rgba(120, 100, 70, 0.5)';
  for (let k = 1; k < 8; k++) {
    const t = k / 8;
    ctx.beginPath();
    ctx.moveTo(-0.5 + 0.2 * t, -0.2 * t);
    ctx.lineTo(-0.4 + 0.2 * t, -0.2 * t);
    ctx.moveTo(-0.1 - 0.2 * t, -0.2 * t);
    ctx.lineTo(0.0 - 0.2 * t, -0.2 * t);
    ctx.stroke();
  }
  // Gate of All Nations: two massive piers with winged bulls
  for (const gx of [-0.36, -0.14]) {
    path(ctx, `M ${gx - 0.055} -0.2 L ${gx - 0.055} -0.62 L ${gx + 0.055} -0.62 L ${gx + 0.055} -0.2 Z`, hgrad(ctx, gx - 0.055, gx + 0.055, [shade, light, shade]), edge, 0.004);
    // Bull relief: body, legs, wing, bearded head
    const by = -0.3;
    path(ctx, `M ${gx - 0.04} ${by} L ${gx - 0.04} ${by - 0.12} Q ${gx - 0.02} ${by - 0.16} ${gx + 0.03} ${by - 0.15} L ${gx + 0.04} ${by - 0.1} L ${gx + 0.04} ${by} Z`, 'rgba(120, 100, 70, 0.35)');
    path(ctx, `M ${gx - 0.035} ${by - 0.13} Q ${gx - 0.04} ${by - 0.25} ${gx + 0.01} ${by - 0.28} L ${gx} ${by - 0.15} Z`, 'rgba(120, 100, 70, 0.3)');
    path(ctx, `M ${gx + 0.02} ${by - 0.15} L ${gx + 0.02} ${by - 0.22} Q ${gx + 0.045} ${by - 0.24} ${gx + 0.05} ${by - 0.2} L ${gx + 0.045} ${by - 0.15} Z`, 'rgba(120, 100, 70, 0.4)');
    ctx.fillStyle = 'rgba(120, 100, 70, 0.4)';
    ctx.fillRect(gx - 0.06, -0.635, 0.12, 0.02);
  }
  // Columns of the Apadana, some still standing tall with double-bull capitals, some broken
  const cols: [number, number][] = [
    [0.08, 0.88],
    [0.17, 0.92],
    [0.26, 0.6],
    [0.35, 0.9],
    [0.44, 0.38],
    [0.53, 0.86],
    [0.62, 0.3],
    [0.71, 0.84],
  ];
  for (const [cx, top] of cols) {
    const y1 = -top;
    path(ctx, `M ${cx - 0.016} -0.2 L ${cx - 0.013} ${y1} L ${cx + 0.013} ${y1} L ${cx + 0.016} -0.2 Z`, hgrad(ctx, cx - 0.016, cx + 0.016, [shade, light, shade]), edge, 0.003);
    ctx.strokeStyle = 'rgba(120, 100, 70, 0.35)';
    ctx.lineWidth = 0.003;
    ctx.beginPath();
    ctx.moveTo(cx - 0.004, -0.21);
    ctx.lineTo(cx - 0.004, y1);
    ctx.moveTo(cx + 0.005, -0.21);
    ctx.lineTo(cx + 0.005, y1);
    ctx.stroke();
    // Base
    path(ctx, `M ${cx - 0.03} -0.2 L ${cx - 0.024} -0.225 L ${cx + 0.024} -0.225 L ${cx + 0.03} -0.2 Z`, light, edge, 0.003);
    if (top > 0.8) {
      // Capital: two bull foreparts back to back
      path(ctx, `M ${cx - 0.055} ${y1 - 0.02} L ${cx - 0.06} ${y1 - 0.05} Q ${cx - 0.03} ${y1 - 0.07} ${cx} ${y1 - 0.045} Q ${cx + 0.03} ${y1 - 0.07} ${cx + 0.06} ${y1 - 0.05} L ${cx + 0.055} ${y1 - 0.02} L ${cx + 0.02} ${y1} L ${cx - 0.02} ${y1} Z`, light, edge, 0.003);
    } else {
      // Broken top
      path(ctx, `M ${cx - 0.013} ${y1} L ${cx - 0.006} ${y1 - 0.02} L ${cx + 0.003} ${y1 - 0.008} L ${cx + 0.013} ${y1 - 0.016} L ${cx + 0.013} ${y1} Z`, light, edge, 0.003);
    }
  }
  // Stone doorways of the palace
  for (const dx of [0.82, 0.94]) {
    path(ctx, `M ${dx - 0.045} -0.2 L ${dx - 0.045} -0.44 L ${dx + 0.045} -0.44 L ${dx + 0.045} -0.2 L ${dx + 0.025} -0.2 L ${dx + 0.025} -0.41 L ${dx - 0.025} -0.41 L ${dx - 0.025} -0.2 Z`, light, edge, 0.003);
    path(ctx, `M ${dx - 0.05} -0.44 L ${dx - 0.05} -0.46 L ${dx + 0.05} -0.46 L ${dx + 0.05} -0.44 Z`, shade, edge, 0.003);
  }
}

/** How wide each landmark is, in units of its height. */
const WIDTH: Record<LandmarkId, number> = {
  azadi: 1.45,
  milad: 0.25,
  'rasht-hall': 1.45,
  'sio-se-pol': 3.6,
  naqsh: 1.55,
  persepolis: 2.05,
};

export function landmarkWidth(id: LandmarkId): number {
  return WIDTH[id];
}

/** Draws one landmark with its base centre at (cx, baseY), `size` pixels tall. */
export function drawLandmark(ctx: Ctx, spec: BackdropLayer, cx: number, baseY: number, size: number): void {
  if (!spec.landmark) return;
  ctx.save();
  ctx.translate(cx, baseY);
  ctx.scale(size, size);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const light = spec.top;
  const shade = spec.bottom;
  switch (spec.landmark) {
    case 'azadi':
      azadi(ctx, light, shade);
      break;
    case 'milad':
      milad(ctx, light, shade);
      break;
    case 'rasht-hall':
      rashtHall(ctx, light, shade);
      break;
    case 'sio-se-pol':
      sioSePol(ctx, light, shade, spec.accent ?? '#5aa7c9');
      break;
    case 'naqsh':
      naqsh(ctx, light, shade);
      break;
    case 'persepolis':
      persepolis(ctx, light, shade);
      break;
  }
  ctx.restore();
}
