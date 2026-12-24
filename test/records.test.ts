import { describe, expect, it } from 'vitest';
import { RECORD_NEAR, recordAhead, roadRecord, type RecordMark } from '../src/game/records';

const leader: RecordMark = { kind: 'leader', username: 'ali', distance: 2630 };
const challenge: RecordMark = { kind: 'challenge', username: 'sara', distance: 2100 };

describe("the road's record", () => {
  it("is the first on the leaderboard, however far the player's own best is", () => {
    expect(roadRecord({ username: 'ali', distance: 2630 }, false, 1500)).toEqual(leader);
    expect(roadRecord({ username: 'ali', distance: 2630 }, false, 3000)).toEqual(leader);
  });

  it('is the player’s own when they are the first, with a best the server may not have yet', () => {
    expect(roadRecord({ username: 'peyman', distance: 2630 }, true, 2630)).toEqual({ kind: 'own', username: 'peyman', distance: 2630 });
    expect(roadRecord({ username: 'peyman', distance: 2630 }, true, 2900)?.distance).toBe(2900);
    // On a new device, before the account's progress has come in.
    expect(roadRecord({ username: 'peyman', distance: 2630 }, true, 0)?.distance).toBe(2630);
  });

  it('is not a distance of a few meters', () => {
    expect(roadRecord({ username: 'ali', distance: 19 }, false, 0)).toBeNull();
    expect(roadRecord({ username: 'ali', distance: 20 }, false, 0)?.distance).toBe(20);
  });
});

describe('the record ahead of a run', () => {
  it('is how far the run fell short of it', () => {
    expect(recordAhead(1210, leader)).toEqual({ ...leader, left: 1420 });
    expect(recordAhead(1000, challenge)).toEqual({ ...challenge, left: 1100 });
  });

  it('is none on a road without a record', () => {
    expect(recordAhead(0, null)).toBeNull();
    expect(recordAhead(500, null, RECORD_NEAR)).toBeNull();
  });

  it('is passed only by getting further: level with it, there is a meter to go', () => {
    expect(recordAhead(2629, leader)?.left).toBe(1);
    expect(recordAhead(2630, leader)?.left).toBe(1);
    expect(recordAhead(2631, leader)).toBeNull();
  });

  it('comes up while driving from a kilometre away, and not before', () => {
    for (const record of [leader, challenge]) {
      expect(recordAhead(0, record, RECORD_NEAR)).toBeNull();
      expect(recordAhead(record.distance - RECORD_NEAR - 1, record, RECORD_NEAR)).toBeNull();
      expect(recordAhead(record.distance - RECORD_NEAR, record, RECORD_NEAR)?.left).toBe(RECORD_NEAR);
      expect(recordAhead(record.distance - 1, record, RECORD_NEAR)?.left).toBe(1);
      expect(recordAhead(record.distance + 1, record, RECORD_NEAR)).toBeNull();
    }
  });
});
