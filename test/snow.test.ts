import { describe, expect, it } from 'vitest';
import { getLevel } from '../src/game/levels';
import { snowCoverAt, snowfallAt, snowGripAt } from '../src/game/world/snow';

describe('Deylaman snow', () => {
  const spec = getLevel('deylaman').theme.snow!;

  it('starts in the sun, snows lightly for a long while, then hard, then stops with the snow left lying', () => {
    expect(snowfallAt(spec, 100).snow).toBe(0);
    expect(snowfallAt(spec, 100).cloud).toBeLessThan(0.05);
    expect(snowCoverAt(spec, 100)).toBe(0);
    for (let s = 450; s <= 1150; s += 50) {
      expect(snowfallAt(spec, s).snow).toBeGreaterThan(0.1);
      expect(snowfallAt(spec, s).snow).toBeLessThan(0.45);
    }
    expect(snowfallAt(spec, 1500).snow).toBe(1);
    expect(snowfallAt(spec, 2300)).toEqual({ snow: 0, cloud: 0 });
    expect(snowCoverAt(spec, 2300)).toBe(1);
    expect(snowCoverAt(spec, 9000)).toBe(1);
  });

  it('settles more and more, and makes the road a little slippery', () => {
    for (let s = 0; s < 3000; s += 25) expect(snowCoverAt(spec, s + 25)).toBeGreaterThanOrEqual(snowCoverAt(spec, s));
    expect(snowGripAt(spec, 100)).toBe(1);
    expect(snowGripAt(spec, 2300)).toBeCloseTo(1 - spec.grip);
  });

  it('only on Deylaman', () => {
    expect(getLevel('alps').theme.snow).toBeUndefined();
  });
});
