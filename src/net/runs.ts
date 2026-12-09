// Sends a signed-in player's runs to the server for the leaderboards: the run is opened when the start lights
// begin (so the server times it) and finished with the distance at game over. Guests' runs stay on the device.

import { bus, type RunRank } from '../bus';
import { api } from './api';
import { forgetChallenges } from './challenges';
import { forgetLeader } from './leader';
import { currentAccount } from './session';
import { takeServerSave } from './sync';

let open: Promise<number | null> | null = null;
let last: RunRank | null = null;

/** The server's answer for the latest run, if it came. */
export const lastRunRank = (): RunRank | null => last;

let started = false;

export function startRunReporting(): void {
  if (started) return;
  started = true;
  bus.on('game:runstart', ({ levelId, carId, test }) => {
    last = null;
    // Test drives from the level editor aren't runs.
    open = currentAccount() && !test
      ? api.startRun({ levelId, carId }).then(
          (r) => r.runId,
          () => null, // offline: this run isn't counted
        )
      : null;
  });
  // Leaving a run part-way: it never finishes (the server forgets it after a while).
  bus.on('ui:restart', () => (open = null));
  bus.on('ui:title', () => (open = null));
  bus.on('game:over', (result) => {
    const run = open;
    open = null;
    if (!run) return;
    void run.then(async (runId) => {
      if (runId === null || !currentAccount()) return;
      try {
        const res = await api.finishRun(runId, { distance: result.distance, coins: result.coins + result.bonus, reason: result.reason });
        last = { levelId: result.levelId, best: res.best, newBest: res.newBest, rank: res.rank, challenges: res.challenges };
        if (res.newBest) forgetLeader(result.levelId);
        // A challenge won: its prize is in the save the server sent, and the list has changed.
        if (res.save) takeServerSave(res.save);
        if (res.challenges) forgetChallenges();
        bus.emit('net:runresult', last);
      } catch {
        // Offline, or not believable: nothing to show.
      }
    });
  });
}
