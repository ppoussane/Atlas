// The records a run goes for: the distance of the challenge it's for, the top of the level's leaderboard (somebody
// else's) and the player's own best. The race counts down the last kilometre to one, and the cards at the end of a run
// say how far away it was. RaceScene works them out; ui/Hud.tsx and ui/Screens.tsx show them.

export type RecordKind = 'challenge' | 'leader' | 'own';

export interface RecordMark {
  kind: RecordKind;
  /** Whose it is (empty for the player's own best). */
  username: string;
  distance: number;
}

/** A record the run hasn't passed, and the meters left to it. */
export interface RecordAhead extends RecordMark {
  left: number;
}

/** From this many meters away, the race shows that a record is coming up. */
export const RECORD_NEAR = 1000;

/** The one that matters most first. */
const ORDER: readonly RecordKind[] = ['challenge', 'leader', 'own'];

/**
 * The record ahead of a run that has got `distance` whole meters, no more than `reach` meters away. With several, the
 * one that matters most: the challenge's distance, then the level's record, then the player's own best.
 */
export function recordAhead(distance: number, marks: readonly RecordMark[], reach = Infinity): RecordAhead | null {
  let found: RecordAhead | null = null;
  for (const mark of marks) {
    // A run has to get further than a record to pass it: level with it, there's a meter to go.
    if (distance > mark.distance) continue;
    const left = Math.max(1, mark.distance - distance);
    if (left > reach) continue;
    if (!found || ORDER.indexOf(mark.kind) < ORDER.indexOf(found.kind)) found = { ...mark, left };
  }
  return found;
}
