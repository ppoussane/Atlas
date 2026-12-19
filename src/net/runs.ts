// Sends a signed-in player's runs to the server for the leaderboards: the run is opened when the start lights
// begin (so the server times it) and finished with the distance at game over. Guests' runs stay on the device.

import { bus, type RunRank } from '../bus';
import { api } from './api';
import { forgetChallenges } from './challenges';
import { forgetLeader } from './leader';
import { currentAccount } from './session';
import type { RaceEndReason, RaceRunResult } from './types';

let open: Promise<number | null> | null = null;
let openLevel = '';
let last: RunRank | null = null;
/**
 * Where the open run stood when it ended and was then carried on for coins (game:offer): what it counts as if the
 * player leaves it part-way (Restart, Main menu) instead of driving on to its end.
 */
let settled: { distance: number; coins: number; reason: RaceEndReason } | null = null;

/** The server's answer for the latest run, if it came. */
export const lastRunRank = (): RunRank | null => last;

let started = false;

/** Finishes a run on the server; null when it couldn't be counted (offline, or not believable). */
async function finish(run: Promise<number | null>, levelId: string, body: { distance: number; coins: number; reason: RaceEndReason }): Promise<RaceRunResult | null> {
  const runId = await run;
  if (runId === null || !currentAccount()) return null;
  try {
    const res = await api.finishRun(runId, body);
    if (res.newBest) forgetLeader(levelId);
    // A challenge won: the list (and the player's count of wins) has changed.
    if (res.challenges) forgetChallenges();
    return res;
  } catch {
    return null;
  }
}

export function startRunReporting(): void {
  if (started) return;
  started = true;
  bus.on('game:runstart', ({ levelId, carId, test }) => {
    last = null;
    settled = null;
    openLevel = levelId;
    // Test drives from the level editor aren't runs.
    open = currentAccount() && !test
      ? api.startRun({ levelId, carId }).then(
          (r) => r.runId,
          () => null, // offline: this run isn't counted
        )
      : null;
  });
  bus.on('game:offer', ({ distance, coins, reason }) => {
    settled = { distance, coins, reason };
  });
  // Leaving a run part-way: it never finishes (the server forgets it after a while), unless it had ended once and
  // been carried on since. The game shows nothing about it: the player has moved on.
  const leave = () => {
    const run = open;
    const at = settled;
    open = null;
    settled = null;
    if (run && at) void finish(run, openLevel, at);
  };
  bus.on('ui:restart', leave);
  bus.on('ui:title', leave);
  bus.on('game:over', (result) => {
    const run = open;
    open = null;
    settled = null;
    if (!run) return;
    void finish(run, result.levelId, { distance: result.distance, coins: result.coins + result.bonus, reason: result.reason }).then((res) => {
      if (!res) return;
      last = { levelId: result.levelId, best: res.best, newBest: res.newBest, rank: res.rank, challenges: res.challenges, wins: res.wins };
      bus.emit('net:runresult', last);
    });
  });
}
