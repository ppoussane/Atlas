import { MAX_DPR, MIN_DPR } from '../config';

// How sharp the race is drawn. A phone's screen has two to four pixels for every CSS pixel, and a picture drawn in all
// of them is crisp; but not every phone can fill that many 60 times a second. So the race starts as sharp as the
// screen (up to MAX_DPR), times its frames while the player drives, and gets a step coarser if they come too slowly:
// never under MIN_DPR, which is sharp enough on any screen. A coarser picture that doesn't make it faster is undone:
// then it's something else that takes the time. What was found is kept on the device for a while.

/** Fewer frames a second than this look jerky. */
const SMOOTH_FPS = 50;
/** Driving time (seconds) that doesn't count: at the start, after a break, and after the picture changed. */
const WARM_UP = 1.5;
/** Seconds of driving to average over. */
const WINDOW = 2.5;
/** A coarser picture has to bring this much more speed to be worth it. */
const HELPED = 1.1;

/** The canvas pixels per CSS pixel to choose from on a screen with `dpr` of them, sharpest first. */
export function ratiosFor(dpr: number): number[] {
  const top = Math.min(dpr, MAX_DPR);
  if (top <= MIN_DPR) return [top];
  // Halfway by the number of pixels, when that's far enough from both ends to matter.
  const middle = Math.sqrt(top * MIN_DPR);
  return middle - MIN_DPR > 0.2 ? [top, middle, MIN_DPR] : [top, MIN_DPR];
}

/** Picks one of `steps` pictures, the sharpest being 0, from how long the frames take. */
export class Sharpness {
  private skip = WARM_UP;
  private time = 0;
  private frames = 0;
  /** The rate in the last windows that were too slow. */
  private slow: number[] = [];
  /** After a step down: the rate before it, until it's clear whether that helped. */
  private before: number | null = null;

  constructor(
    private readonly steps: number,
    public step = 0,
    /** A coarser picture didn't help: it stays as it is. */
    public settled = false,
  ) {}

  /** The player isn't driving: what the frames take now says nothing. */
  rest(): void {
    this.skip = WARM_UP;
    this.time = 0;
    this.frames = 0;
  }

  /** A frame while driving took `dt` seconds. Whether the picture should change now, to the one in `step`. */
  frame(dt: number): boolean {
    if (this.settled) return false;
    // The game was away for a moment (a call, another app).
    if (dt > 1) {
      this.rest();
      return false;
    }
    if (this.skip > 0) {
      this.skip -= dt;
      return false;
    }
    this.time += dt;
    this.frames++;
    if (this.time < WINDOW) return false;
    const fps = this.frames / this.time;
    this.time = 0;
    this.frames = 0;

    if (this.before !== null) {
      const helped = fps >= SMOOTH_FPS || fps >= this.before * HELPED;
      this.before = null;
      if (!helped) {
        this.settled = true;
        this.step--;
        return true;
      }
    }
    if (fps >= SMOOTH_FPS || this.step === this.steps - 1) {
      this.slow = [];
      return false;
    }
    this.slow.push(fps);
    if (this.slow.length < 2) return false;
    this.before = this.slow.reduce((sum, n) => sum + n, 0) / this.slow.length;
    this.slow = [];
    this.step++;
    this.rest();
    return true;
  }
}

// ---------------------------------------------------------------- on this device

const KEY = 'road-atlas.picture';
/** Then the sharpest picture gets another try: the phone may just have been hot, or busy. */
const KEEP_MS = 14 * 24 * 3600 * 1000;

interface Saved {
  dpr: number;
  step: number;
  settled: boolean;
  at: number;
}

let dpr = 0;
let ratios: number[] = [1];
let sharpness = new Sharpness(1);
let changed: (() => void) | null = null;

function load(steps: number): Sharpness {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Saved | null;
    if (saved && saved.dpr === dpr && Date.now() - saved.at < KEEP_MS && saved.step >= 0 && saved.step < steps) return new Sharpness(steps, saved.step, saved.settled === true);
  } catch {
    // No storage, or something else in it: start from the top.
  }
  // A phone with very little memory has little to draw with, too.
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  return new Sharpness(steps, memory <= 2 ? steps - 1 : 0);
}

function save(): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ dpr, step: sharpness.step, settled: sharpness.settled, at: Date.now() } satisfies Saved));
  } catch {
    // It's found again next time.
  }
}

/** Canvas pixels for every CSS pixel, for the screen the game is on now. */
export function pictureRatio(): number {
  const now = Math.round((window.devicePixelRatio || 1) * 100) / 100;
  if (now !== dpr) {
    dpr = now;
    ratios = ratiosFor(now);
    sharpness = load(ratios.length);
  }
  return ratios[sharpness.step];
}

/** How much finer the scenery is painted than on a screen with MIN_DPR (1 for that and anything less). */
export const pictureDetail = (): number => Math.max(1, pictureRatio() / MIN_DPR);

/** Called when the picture should be drawn at another `pictureRatio`. */
export function onPictureChange(redraw: (() => void) | null): void {
  changed = redraw;
}

/** The race calls this for every frame: how long the last one took (seconds), while the player drives. */
export function timePicture(dt: number, driving: boolean): void {
  if (!driving) return sharpness.rest();
  if (!sharpness.frame(dt)) return;
  save();
  changed?.();
}
