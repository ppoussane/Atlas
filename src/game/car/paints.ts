import type { VehicleBody } from './carData';

// Paint jobs from the garage's paint shop: a colour from the palette in one of the finishes. Gloss comes with
// every vehicle; the other finishes are bought once per vehicle, and then every colour in them is free.
// Pure data and colour maths (no DOM), shared by the game and the server (which checks saved paint jobs).

export type FinishId = 'gloss' | 'metallic' | 'pearl' | 'matte' | 'candy' | 'chrome';

export interface Finish {
  id: FinishId;
  name: string;
  /** Coins to unlock it for one vehicle (0: always there). */
  price: number;
  desc: string;
}

export const FINISHES: Finish[] = [
  { id: 'gloss', name: 'Gloss', price: 0, desc: 'Classic shiny paint' },
  { id: 'metallic', name: 'Metallic', price: 300, desc: 'Fine flakes that sparkle' },
  { id: 'pearl', name: 'Pearl', price: 600, desc: 'Changes colour in the light' },
  { id: 'matte', name: 'Matte', price: 800, desc: 'Flat and dark, no shine' },
  { id: 'candy', name: 'Candy', price: 1200, desc: 'Deep, glowing colour' },
  { id: 'chrome', name: 'Chrome', price: 2500, desc: 'A mirror you can drive' },
];

export const FINISH_IDS = FINISHES.map((f) => f.id);

export interface PaintColor {
  id: string;
  name: string;
  /** Empty for 'factory': the model's own colour. */
  hex: string;
}

export const COLORS: PaintColor[] = [
  { id: 'factory', name: 'Factory', hex: '' },
  { id: 'white', name: 'White', hex: '#eef1f5' },
  { id: 'silver', name: 'Silver', hex: '#bcc3cc' },
  { id: 'grey', name: 'Grey', hex: '#69717c' },
  { id: 'black', name: 'Black', hex: '#25282e' },
  { id: 'red', name: 'Red', hex: '#d3202c' },
  { id: 'maroon', name: 'Maroon', hex: '#7a1a2a' },
  { id: 'orange', name: 'Orange', hex: '#ee6a1c' },
  { id: 'yellow', name: 'Yellow', hex: '#f2c00f' },
  { id: 'lime', name: 'Lime', hex: '#86c33c' },
  { id: 'green', name: 'Green', hex: '#1f7a45' },
  { id: 'teal', name: 'Teal', hex: '#12868e' },
  { id: 'sky', name: 'Sky blue', hex: '#4aa3e0' },
  { id: 'blue', name: 'Blue', hex: '#1f4fb5' },
  { id: 'navy', name: 'Navy', hex: '#1b2a52' },
  { id: 'purple', name: 'Purple', hex: '#6a3aa8' },
  { id: 'pink', name: 'Pink', hex: '#e0578e' },
  { id: 'bronze', name: 'Bronze', hex: '#9a6a3a' },
  { id: 'gold', name: 'Gold', hex: '#c9a23a' },
];

export const COLOR_IDS = COLORS.map((c) => c.id);

export interface PaintChoice {
  /** A palette colour id ('factory': the model's own colour). */
  color: string;
  finish: FinishId;
}

export const FACTORY_PAINT: PaintChoice = { color: 'factory', finish: 'gloss' };

export const getFinish = (id: string): Finish => FINISHES.find((f) => f.id === id) ?? FINISHES[0];
export const getColor = (id: string): PaintColor => COLORS.find((c) => c.id === id) ?? COLORS[0];
export const isFactory = (p: PaintChoice | undefined): boolean => !p || (p.color === 'factory' && p.finish === 'gloss');

// ---------------------------------------------------------------- colour maths

type Hsl = [h: number, s: number, l: number];

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export function hexToHsl(hex: string): Hsl {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const n = m ? parseInt(m[1], 16) : 0x808080;
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}

export function hslToHex([h, s, l]: Hsl): string {
  const hue = (((h % 360) + 360) % 360) / 360;
  const sat = clamp01(s);
  const lig = clamp01(l);
  const f = (t: number) => {
    const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
    const p = 2 * lig - q;
    let x = t;
    if (x < 0) x += 1;
    if (x > 1) x -= 1;
    if (x < 1 / 6) return p + (q - p) * 6 * x;
    if (x < 1 / 2) return q;
    if (x < 2 / 3) return p + (q - p) * (2 / 3 - x) * 6;
    return p;
  };
  const to = (v: number) =>
    Math.round(clamp01(v) * 255)
      .toString(16)
      .padStart(2, '0');
  return sat === 0 ? `#${to(lig).repeat(3)}` : `#${to(f(hue + 1 / 3))}${to(f(hue))}${to(f(hue - 1 / 3))}`;
}

/** The colour with its lightness moved by `dl` and saturation scaled by `ks`, hue turned by `dh` degrees. */
export function tone(hex: string, dl: number, ks = 1, dh = 0): string {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex([h + dh, s * ks, l + dl]);
}

/** The three shades a body is painted with (shoulders, middle, sills) for a colour in a finish. */
export function paintShades(hex: string, finish: FinishId): { light: string; base: string; dark: string } {
  switch (finish) {
    case 'metallic':
      return { light: tone(hex, 0.3, 0.9), base: hex, dark: tone(hex, -0.3, 1.05) };
    case 'pearl':
      return { light: tone(hex, 0.26, 0.85, 28), base: tone(hex, 0.04, 1, 6), dark: tone(hex, -0.24, 1.1, -24) };
    case 'matte':
      return { light: tone(hex, 0.06, 0.8), base: tone(hex, -0.02, 0.8), dark: tone(hex, -0.14, 0.8) };
    case 'candy':
      return { light: tone(hex, 0.18, 1.3), base: tone(hex, -0.04, 1.35), dark: tone(hex, -0.34, 1.4) };
    case 'chrome':
      return { light: tone(hex, 0.42, 0.35), base: tone(hex, 0.12, 0.45), dark: tone(hex, -0.32, 0.6) };
    default:
      return { light: tone(hex, 0.24), base: hex, dark: tone(hex, -0.26) };
  }
}

/** A short key for texture names: 'red-metallic'. */
export const paintKey = (p: PaintChoice): string => `${p.color}-${p.finish}`;

/**
 * The vehicle with a paint job: a car's body colour and finish, a motorcycle's plastics or fairing. The factory
 * paint gives back the model as drawn.
 */
export function paintedBody(body: VehicleBody, paint: PaintChoice | undefined): VehicleBody {
  if (!paint || isFactory(paint)) return body;
  const color = getColor(paint.color);
  const hex = color.hex || body.paint.base;
  const shades = paintShades(hex, paint.finish);
  const key = paintKey(paint);
  if (body.kind === 'bike') {
    // A bike's paint is its main plastics/fairing colour; matte and chrome tone it like the cars.
    return { ...body, paint: shades, finish: paint.finish, paintKey: key, bike: { ...body.bike, main: color.hex ? shades.base : body.bike.main } };
  }
  return { ...body, paint: shades, finish: paint.finish, paintKey: key };
}
