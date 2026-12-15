import { describe, expect, it } from 'vitest';
import { freshNotes } from '../src/net/notifications';
import type { RaceNotification } from '../src/net/types';

const note = (id: number, read = false): RaceNotification => ({
  id,
  kind: 'record_beaten',
  actor: { id: 2, username: 'ali' },
  levelId: 'tehran',
  level: null,
  challengeId: null,
  mine: 800,
  theirs: 900,
  flag: false,
  createdAt: '2026-12-15T10:00:00.000Z',
  read,
});

describe('notifications popping up', () => {
  it('pops up the unread ones newer than the last that did, oldest first', () => {
    const notes = [note(9), note(8, true), note(7), note(5)];
    expect(freshNotes(notes, 6).map((n) => n.id)).toEqual([7, 9]);
    expect(freshNotes(notes, 9)).toEqual([]);
  });

  it("pops up none the first time a player's list loads on a device (the bell counts them)", () => {
    expect(freshNotes([note(3)], null)).toEqual([]);
    expect(freshNotes([note(3)], 0).map((n) => n.id)).toEqual([3]);
  });
});
