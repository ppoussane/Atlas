import { describe, expect, it } from 'vitest';
import { getLevel, LEVELS } from '../src/game/levels';
import { BUMP_HALF, BUMP_HEIGHT, difficultyAt, maxSlope, STAGES, Track, type TrackSpec } from '../src/game/world/track';

const spec = (extra: Partial<TrackSpec> = {}): TrackSpec => ({
  seed: 1402,
  hillHeight: 0.85,
  bumpiness: 0.7,
  flatStart: 14,
  length: 6000,
  wavelength: 1.05,
  ...extra,
});

describe('speed bumps', () => {
  const track = new Track(spec({ speedBumps: 500 }));

  it('sit just past every 500 m sign', () => {
    expect(track.bumpsIn(0, 2100)).toEqual([504, 1004, 1504, 2004]);
    expect(track.bump(504)).toBeCloseTo(BUMP_HEIGHT);
    expect(track.bump(504 + BUMP_HALF / 2)).toBeCloseTo(BUMP_HEIGHT / 2);
    expect(track.bump(504 + BUMP_HALF)).toBeCloseTo(0);
    expect(track.bump(300)).toBe(0);
    // The road you drive on and the road you see both have them.
    expect(track.height(504) - track.natural(504)).toBeCloseTo(BUMP_HEIGHT);
    expect(track.bed(504)).toBeCloseTo(track.height(504));
  });

  it('get extra ground vertices, on one grid that every chunk agrees on', () => {
    const whole = track.groundXs(1470, 1540, 0.5);
    // Two chunks with their seam (1504) in the middle of a bump see the same vertices.
    const left = track.groundXs(1488 - 0.5, 1504 + 0.5, 0.5);
    const right = track.groundXs(1504 - 0.5, 1520 + 0.5, 0.5);
    expect(whole.filter((x) => x >= 1487.5 && x <= 1504.5)).toEqual(left);
    expect(whole.filter((x) => x >= 1503.5 && x <= 1520.5)).toEqual(right);
    // Every half meter away from bumps, every eighth of a meter over them.
    expect(whole.filter((x) => x < 1500)).toEqual(Array.from({ length: 60 }, (_, i) => 1470 + i * 0.5));
    expect(whole.filter((x) => Math.abs(x - 1504) <= BUMP_HALF).length).toBe(2 * Math.floor(BUMP_HALF / 0.125) + 1);
    for (let i = 1; i < whole.length; i++) expect(whole[i] - whole[i - 1]).toBeGreaterThan(0.1);
  });
});

describe('mud', () => {
  const track = new Track(spec({ dirt: true, speedBumps: 500 }));

  it('comes in patches of a few meters, the same for everyone, never on a speed bump', () => {
    const patches = track.dirtIn(0, 6000);
    expect(patches.length).toBeGreaterThan(20);
    expect(new Track(spec({ dirt: true, speedBumps: 500 })).dirtIn(0, 6000)).toEqual(patches);
    for (const p of patches) {
      expect(p.x1 - p.x0).toBeGreaterThanOrEqual(4);
      expect(p.x1 - p.x0).toBeLessThanOrEqual(13);
      expect(track.bumpsIn(p.x0 - 10, p.x1 + 10)).toEqual([]);
      expect(track.dirtAt((p.x0 + p.x1) / 2)).toBe(true);
      expect(track.dirtAt(p.x0 - 0.5)).toBe(false);
      expect(track.dirtAt(p.x1 + 0.5)).toBe(false);
    }
    // Clean road at the start.
    expect(patches[0].x0).toBeGreaterThan(54);
  });

  it('only on roads that have it', () => {
    const plain = new Track(spec());
    expect(plain.dirtIn(0, 6000)).toEqual([]);
    expect(plain.bumpsIn(0, 6000)).toEqual([]);
    expect(plain.bump(504)).toBe(0);
  });

  it('is on the Rasht road, with speed bumps every 500 m', () => {
    const rasht = getLevel('rasht').track;
    expect(rasht.dirt).toBe(true);
    expect(rasht.speedBumps).toBe(500);
  });
});

describe('difficulty', () => {
  /** The steepest 10% of the road between a and b (meters). */
  const steep = (track: Track, a: number, b: number) => {
    const slopes: number[] = [];
    for (let x = a; x < b; x += 0.5) slopes.push(Math.abs(track.natural(x + 0.5) - track.natural(x - 0.5)));
    slopes.sort((p, q) => p - q);
    return slopes[Math.floor(slopes.length * 0.9)];
  };

  it('starts easy on every level and gets harder stage by stage', () => {
    expect(difficultyAt(0)).toBe(0);
    for (let s = 0; s < 9000; s += 50) expect(difficultyAt(s + 50)).toBeGreaterThanOrEqual(difficultyAt(s));
    for (const level of LEVELS) {
      const track = new Track({ ...level.track, length: 100 });
      const steepness = STAGES.slice(0, -1).map((s, i) => steep(track, s.from + 20, STAGES[i + 1].from));
      expect(steepness[0], `${level.id} starts easy`).toBeLessThan(0.3);
      for (let i = 1; i < steepness.length; i++) expect(steepness[i], `${level.id} ${STAGES[i].name}`).toBeGreaterThan(steepness[i - 1]);
      // By the harder stage even the gentlest road is steep.
      expect(steepness[3], level.id).toBeGreaterThan(0.55);
    }
  });

  it('never climbs steeper than tyres can hold on that road', () => {
    const wild = { ...spec({ hillHeight: 3, bumpiness: 3, wavelength: 0.5, climb: 0.2 }), grip: 0.6 };
    for (const t of [...LEVELS.map((l) => l.track), wild]) {
      const track = new Track({ ...t, length: 100 });
      for (let x = 14; x < 6000; x += 0.5) {
        const slope = Math.abs(track.natural(x + 0.5) - track.natural(x)) / 0.5;
        expect(slope).toBeLessThan(maxSlope(difficultyAt(x + 0.5 - 14), t.grip ?? 0.9) + 0.002);
      }
    }
    // Upgraded tyres hold a little more than the steepest road there is; the starter car's hold the first stages'.
    for (const l of LEVELS) {
      const grip = l.track.grip as number;
      expect(maxSlope(3, grip)).toBeLessThan(Math.sqrt(1.05 * 1.48 * grip));
      expect(maxSlope(STAGES[2].d, grip)).toBeLessThan(Math.sqrt(1.05 * grip));
    }
  });

  it('is the same road whichever part is asked for first', () => {
    const near = new Track(spec());
    const far = new Track(spec());
    far.natural(7000);
    for (let x = 0; x < 7000; x += 13.7) expect(far.natural(x)).toBe(near.natural(x));
  });

  it('names its stages', () => {
    expect(STAGES.map((s) => s.name)).toEqual(['Easy', 'Medium', 'Hard', 'Harder', 'Hardest', 'Extreme']);
  });
});
