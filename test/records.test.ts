import { describe, expect, it } from 'vitest';
import { RECORD_NEAR, recordAhead, type RecordMark } from '../src/game/records';

const own: RecordMark = { kind: 'own', username: '', distance: 1500 };
const leader: RecordMark = { kind: 'leader', username: 'ali', distance: 2630 };
const challenge: RecordMark = { kind: 'challenge', username: 'sara', distance: 2100 };

describe('the record ahead of a run', () => {
  it('is how far the run fell short of', () => {
    expect(recordAhead(1210, [leader])).toEqual({ ...leader, left: 1420 });
    expect(recordAhead(0, [])).toBeNull();
  });

  it("is the challenge's distance first, then the level's record, then the player's own best", () => {
    expect(recordAhead(1000, [own, leader, challenge])).toEqual({ ...challenge, left: 1100 });
    expect(recordAhead(1000, [own, leader])).toEqual({ ...leader, left: 1630 });
    expect(recordAhead(1000, [own])).toEqual({ ...own, left: 500 });
    // Past the challenge's distance, the level's record is next.
    expect(recordAhead(2200, [own, leader, challenge])).toEqual({ ...leader, left: 430 });
    expect(recordAhead(3000, [own, leader, challenge])).toBeNull();
  });

  it('is passed only by getting further: level with it, there is a meter to go', () => {
    expect(recordAhead(2629, [leader])?.left).toBe(1);
    expect(recordAhead(2630, [leader])?.left).toBe(1);
    expect(recordAhead(2631, [leader])).toBeNull();
  });

  it('comes up while driving from a kilometre away', () => {
    expect(recordAhead(2630 - RECORD_NEAR - 1, [leader], RECORD_NEAR)).toBeNull();
    expect(recordAhead(2630 - RECORD_NEAR, [leader], RECORD_NEAR)?.left).toBe(RECORD_NEAR);
    // One further away doesn't hide a nearer one that matters less.
    expect(recordAhead(700, [own, leader, challenge], RECORD_NEAR)).toEqual({ ...own, left: 800 });
    expect(recordAhead(1200, [own, leader, challenge], RECORD_NEAR)?.kind).toBe('challenge');
  });
});
