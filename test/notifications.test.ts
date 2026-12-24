import { describe, expect, it } from 'vitest';
import { PERSIAN } from '../src/i18n';
import { noteWords, pushWorthy } from '../src/net/noteWords';
import { freshNotes } from '../src/net/notifications';
import type { RaceNotification, RaceNotificationKind } from '../src/net/types';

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
  report: null,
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

describe('what notifications say', () => {
  const KINDS: RaceNotificationKind[] = [
    'challenge_received',
    'challenge_accepted',
    'challenge_declined',
    'challenge_expired',
    'challenge_beaten',
    'challenge_held',
    'challenge_missed',
    'record_beaten',
  ];
  const all = KINDS.flatMap((kind) => [false, true].map((flag) => ({ kind, flag, mine: 800, theirs: 900 })));
  const answered = (answer: string) => ({ kind: 'report_answered' as const, flag: false, mine: null, theirs: null, report: { answer } });
  const places = (s: string): string[] => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

  it('says every one in Persian too, with the same places filled in (the game and the alerts)', () => {
    for (const n of all) {
      const { text, vars } = noteWords(n);
      expect(PERSIAN[text], text).toBeDefined();
      expect(places(PERSIAN[text]), text).toEqual(places(text));
      expect(places(text), text).toEqual([...Object.keys(vars), 'level', 'name'].sort());
    }
  });

  it('says how a bug report was answered: the start of a long answer, on one line', () => {
    const { text, vars } = noteWords(answered('Fixed!\n\nIt comes with the next update.'));
    expect(places(PERSIAN[text])).toEqual(['answer']);
    expect(vars).toEqual({ answer: 'Fixed! It comes with the next update.' });
    const long = String(noteWords(answered('درست شد. '.repeat(40))).vars.answer);
    expect([...long].length).toBeLessThanOrEqual(120);
    expect(long.endsWith('…')).toBe(true);
  });

  it('says whether a level the player made was approved', () => {
    for (const kind of ['level_approved', 'level_refused'] as const) {
      const { text, vars } = noteWords({ kind, flag: false, mine: null, theirs: null });
      expect(PERSIAN[text], text).toBeDefined();
      expect([places(text), places(PERSIAN[text]), vars]).toEqual([['level'], ['level'], {}]);
      expect(pushWorthy({ kind, flag: false })).toBe(true);
    }
  });

  it('has words for a kind from a newer server than the game (an app stays as it was installed)', () => {
    const { text, vars } = noteWords({ kind: 'something_new' as RaceNotificationKind, flag: false, mine: null, theirs: null });
    expect(PERSIAN[text], text).toBeDefined();
    expect(vars).toEqual({});
  });

  it('alerts the phone about challenges, answers and records taken, not every best passed', () => {
    expect(all.filter((n) => !pushWorthy(n)).map((n) => [n.kind, n.flag])).toEqual([['record_beaten', false]]);
    expect(pushWorthy(answered('Fixed'))).toBe(true);
  });
});
