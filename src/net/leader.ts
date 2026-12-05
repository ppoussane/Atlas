// The top of each level's leaderboard: the race marks the record on the road with a flag, and celebrates when a
// run passes it. Asked for as a run's level is set up; answers are kept for a couple of minutes.

import { api } from './api';
import { currentAccount } from './session';

export interface Leader {
  userId: number;
  username: string;
  distance: number;
}

const FRESH_MS = 2 * 60 * 1000;
const cache = new Map<string, { at: number; leader: Leader | null }>();

/** Whether the record is the signed-in player's own. */
export const isMine = (leader: Leader): boolean => leader.userId === currentAccount()?.user.id;

/** The level's record holder (null: nobody has a counted run yet), or undefined when the server can't be reached. */
export async function fetchLeader(levelId: string): Promise<Leader | null | undefined> {
  const hit = cache.get(levelId);
  if (hit && Date.now() - hit.at < FRESH_MS) return hit.leader;
  try {
    const board = await api.leaderboard(levelId, 1);
    const top = board.rows[0];
    const leader = top ? { userId: top.userId, username: top.username, distance: top.distance } : null;
    cache.set(levelId, { at: Date.now(), leader });
    return leader;
  } catch {
    return undefined;
  }
}

/** A counted run may have changed the board: ask again next time. */
export function forgetLeader(levelId: string): void {
  cache.delete(levelId);
}
