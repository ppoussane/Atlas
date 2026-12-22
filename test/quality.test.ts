import { describe, expect, it } from 'vitest';
import { ratiosFor, Sharpness } from '../src/game/quality';

/** Drives for `seconds` at `fps` frames a second; the pictures it went to on the way. */
function drive(sharpness: Sharpness, seconds: number, fps: number | ((step: number) => number)): number[] {
  const steps: number[] = [];
  for (let t = 0; t < seconds;) {
    const dt = 1 / (typeof fps === 'number' ? fps : fps(sharpness.step));
    if (sharpness.frame(dt)) steps.push(sharpness.step);
    t += dt;
  }
  return steps;
}

describe('the pictures to choose from', () => {
  it("start at the screen's own pixels, up to three for each CSS pixel", () => {
    expect(ratiosFor(2.75)[0]).toBe(2.75);
    expect(ratiosFor(3)[0]).toBe(3);
    expect(ratiosFor(4)[0]).toBe(3);
  });

  it('go down to two, halfway in between when there is room', () => {
    for (const dpr of [2.5, 2.75, 3, 3.5]) {
      const ratios = ratiosFor(dpr);
      expect(ratios).toHaveLength(3);
      expect(ratios[2]).toBe(2);
      // Each step saves the same share of the pixels.
      expect(ratios[1] ** 2 / ratios[0] ** 2).toBeCloseTo(ratios[2] ** 2 / ratios[1] ** 2);
    }
    expect(ratiosFor(2.25)).toEqual([2.25, 2]);
  });

  it("are the screen's own only, when it has two or fewer", () => {
    expect(ratiosFor(1)).toEqual([1]);
    expect(ratiosFor(1.5)).toEqual([1.5]);
    expect(ratiosFor(2)).toEqual([2]);
  });
});

describe('how sharp the race is drawn', () => {
  it('stays as sharp as it goes on a phone that keeps up', () => {
    const s = new Sharpness(3);
    expect(drive(s, 60, 60)).toEqual([]);
    expect(drive(s, 60, 120)).toEqual([]);
    // A stumble now and then doesn't count: two slow stretches in a row do.
    for (let i = 0; i < 10; i++) {
      expect(drive(s, 2.5, 35)).toEqual([]);
      expect(drive(s, 5, 60)).toEqual([]);
    }
  });

  it("gets coarser one step at a time on a phone that doesn't, for as long as that helps", () => {
    const s = new Sharpness(3);
    expect(drive(s, 30, (step) => [32, 42, 57][step])).toEqual([1, 2]);
    expect(s.settled).toBe(false);
    // One step can be enough.
    expect(drive(new Sharpness(3), 60, (step) => [40, 55, 60][step])).toEqual([1]);
    // It never goes further than the last one.
    expect(drive(new Sharpness(3), 60, (step) => [20, 25, 30][step])).toEqual([1, 2]);
  });

  it("goes back and stays there when a coarser picture isn't any faster", () => {
    const s = new Sharpness(3);
    expect(drive(s, 60, 30)).toEqual([1, 0]);
    expect(s.settled).toBe(true);
    expect(drive(s, 60, 20)).toEqual([]);
  });

  it('counts only driving: not the first moments, breaks, or the time the game was away', () => {
    const s = new Sharpness(3);
    for (let i = 0; i < 20; i++) {
      expect(drive(s, 1.4, 10)).toEqual([]);
      s.rest();
    }
    // A phone call in the middle: the frame it took says nothing about the picture.
    expect(drive(s, 3, 60)).toEqual([]);
    expect(s.frame(45)).toBe(false);
    expect(drive(s, 30, 60)).toEqual([]);
    expect(s.step).toBe(0);
  });
});
