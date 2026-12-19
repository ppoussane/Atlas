import { describe, expect, it } from 'vitest';
import { CHALLENGE_BADGES, nextBadge, topBadge } from '../src/net/challengeRules';
import { needsAttention } from '../src/net/challenges';
import type { RaceChallenge } from '../src/net/types';

const ME = 1;
const RIVAL = { id: 2, username: 'sara' };
const YOU = { id: ME, username: 'ali' };
const at = (h: number) => new Date(Date.UTC(2026, 11, 9, h)).toISOString();
const SEEN = Date.parse(at(10));

/** A challenge between this player and a rival; `sent`: this player sent it. */
function challenge(sent: boolean, fields: Partial<RaceChallenge>): RaceChallenge {
  return {
    id: 1,
    levelId: 'tehran',
    level: null,
    challenger: sent ? YOU : RIVAL,
    opponent: sent ? RIVAL : YOU,
    target: 900,
    status: 'pending',
    createdAt: at(8),
    acceptedAt: null,
    endsAt: at(40),
    finishedAt: null,
    best: null,
    winnerId: null,
    counted: false,
    ...fields,
  };
}

describe('the challenges badge', () => {
  it('counts requests waiting for an answer, however old', () => {
    expect(needsAttention([challenge(false, {})], ME, SEEN)).toBe(1);
    expect(needsAttention([challenge(true, {})], ME, SEEN)).toBe(0);
  });

  it('counts what happened to your own challenges since you looked', () => {
    const accepted = (h: number) => challenge(true, { status: 'active', acceptedAt: at(h) });
    expect(needsAttention([accepted(11)], ME, SEEN)).toBe(1);
    expect(needsAttention([accepted(9)], ME, SEEN)).toBe(0);
    expect(needsAttention([challenge(true, { status: 'declined', finishedAt: at(11) })], ME, SEEN)).toBe(1);
    expect(needsAttention([challenge(true, { status: 'expired', finishedAt: at(11) })], ME, SEEN)).toBe(1);
  });

  it('counts results since you looked, on either side, but not what you did yourself', () => {
    const finished = (sent: boolean, h: number) => challenge(sent, { status: 'finished', finishedAt: at(h), winnerId: RIVAL.id });
    expect(needsAttention([finished(true, 11), finished(false, 12)], ME, SEEN)).toBe(2);
    expect(needsAttention([finished(true, 9)], ME, SEEN)).toBe(0);
    // Winning one with a run: you saw it.
    expect(needsAttention([challenge(false, { status: 'finished', finishedAt: at(11), winnerId: ME })], ME, SEEN)).toBe(0);
    expect(needsAttention([challenge(true, { status: 'finished', finishedAt: at(11), winnerId: ME })], ME, SEEN)).toBe(1);
    // Taking one on, declining or taking back a request: you know.
    expect(needsAttention([challenge(false, { status: 'active', acceptedAt: at(11) })], ME, SEEN)).toBe(0);
    expect(needsAttention([challenge(false, { status: 'declined', finishedAt: at(11) })], ME, SEEN)).toBe(0);
    expect(needsAttention([challenge(true, { status: 'cancelled', finishedAt: at(11) })], ME, SEEN)).toBe(0);
    expect(needsAttention([challenge(false, { status: 'cancelled', finishedAt: at(11) })], ME, SEEN)).toBe(0);
  });
});

describe('badges for challenges won', () => {
  it('climb with the count of wins, from the first', () => {
    expect(topBadge(0)).toBeNull();
    expect(topBadge(1)?.id).toBe('bronze');
    expect(topBadge(4)?.id).toBe('bronze');
    expect(topBadge(5)?.id).toBe('silver');
    expect(topBadge(1000)?.id).toBe('legend');
  });

  it('say which one comes next, until they are all earned', () => {
    expect(nextBadge(0)).toEqual({ id: 'bronze', wins: 1 });
    expect(nextBadge(5)).toEqual({ id: 'gold', wins: 15 });
    expect(nextBadge(CHALLENGE_BADGES.at(-1)!.wins)).toBeNull();
  });

  it('each take more wins than the one before', () => {
    const wins = CHALLENGE_BADGES.map((b) => b.wins);
    expect(wins).toEqual([...wins].sort((a, b) => a - b));
    expect(new Set(wins).size).toBe(wins.length);
  });
});
