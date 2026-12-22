/** Placeholder name. Change it here and it updates everywhere. */
export const GAME_TITLE = 'Jaddeh';

/** Pixels per physics meter at camera zoom 1. */
export const PPM = 64;

/**
 * At rest, the camera shows at least this many meters of world vertically and
 * horizontally, so wide phones and square-ish tablets both frame the car well.
 */
export const VIEW_MIN_H = 10.5;
export const VIEW_MIN_W = 21;

/** Fixed physics step (seconds). Rendering interpolates between steps. */
export const PHYSICS_STEP = 1 / 60;

/** Width of one streamed terrain chunk, in meters. */
export const CHUNK_M = 16;

/**
 * Canvas pixels for every CSS pixel: as many as the screen has, up to MAX_DPR. A phone that's too slow for that gets
 * fewer, down to MIN_DPR (game/quality.ts).
 */
export const MAX_DPR = 3;
export const MIN_DPR = 2;
