// The one record a run goes for. In a challenge that's the distance its sender got; otherwise it's the road's record, the
// top of the level's leaderboard. The race shows it only in the last kilometre to it, and shows no other: not the
// player's own best, unless that is the road's record. The cards at the end of a run say how far away it was.
// RaceScene works it out; ui/Hud.tsx and ui/Screens.tsx show it.

/** own: the road's record when the player holds it. */
export type RecordKind = 'challenge' | 'leader' | 'own';

export interface RecordMark {
  kind: RecordKind;
  /** Whose it is. */
  username: string;
  distance: number;
}

/** A record the run hasn't passed, and the meters left to it. */
export interface RecordAhead extends RecordMark {
  left: number;
}

/** From this many meters away, the race shows that the record is coming up. */
export const RECORD_NEAR = 1000;

/** With nobody further than this (meters), a road has no record yet. */
const RECORD_MIN = 20;

/**
 * The road's record, from the first on the level's leaderboard. When that's the player (`mine`), their own best may be
 * further than the server has heard of so far.
 */
export function roadRecord(first: { username: string; distance: number }, mine: boolean, best: number): RecordMark | null {
  if (first.distance < RECORD_MIN) return null;
  return { kind: mine ? 'own' : 'leader', username: first.username, distance: mine ? Math.max(first.distance, best) : first.distance };
}

/** The record ahead of a run that has got `distance` whole meters, if it's no more than `reach` meters away. */
export function recordAhead(distance: number, record: RecordMark | null, reach = Infinity): RecordAhead | null {
  // A run has to get further than the record to pass it: level with it, there's a meter to go.
  if (!record || distance > record.distance) return null;
  const left = Math.max(1, record.distance - distance);
  return left > reach ? null : { ...record, left };
}
