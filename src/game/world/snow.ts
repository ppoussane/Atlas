// Weather that changes with the distance driven rather than with time: Deylaman starts in the sun and the road
// climbs into the snow. Pure numbers, so the drawing code, the physics and the tests all agree.

/** How the snow goes along a road: where it falls, how hard, and how much of it lies on the ground. */
export interface SnowSpec {
  /** Points along the road (meters from the start): how hard it snows there (0..1) and how cloudy it is (0..1). */
  fall: [at: number, snow: number, cloud: number][];
  /** Points along the road: how much snow lies on the ground there (0 = none, 1 = all white). */
  cover: [at: number, depth: number][];
  /** Grip lost on fully snowy ground (0.15 = 15% less). */
  grip: number;
}

const smooth = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

/** Column `col` of a table of points, at s (eased between points, flat beyond the ends). */
function along<T extends number[]>(table: T[], col: number, s: number): number {
  if (table.length === 0) return 0;
  if (s <= table[0][0]) return table[0][col];
  for (let i = 1; i < table.length; i++) {
    const b = table[i];
    if (s < b[0]) {
      const a = table[i - 1];
      return a[col] + (b[col] - a[col]) * smooth((s - a[0]) / (b[0] - a[0]));
    }
  }
  return table[table.length - 1][col];
}

/** How hard it snows (0..1) and how cloudy it is (0..1) at s meters. */
export function snowfallAt(spec: SnowSpec, s: number): { snow: number; cloud: number } {
  return { snow: along(spec.fall, 1, s), cloud: along(spec.fall, 2, s) };
}

/** How much snow lies on the ground at s meters (0..1). */
export function snowCoverAt(spec: SnowSpec, s: number): number {
  return along(spec.cover, 1, s);
}

/** Grip on the ground at s meters compared with a clear road (1). */
export function snowGripAt(spec: SnowSpec, s: number): number {
  return 1 - spec.grip * snowCoverAt(spec, s);
}
