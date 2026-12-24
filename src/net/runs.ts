// Sends runs to the server: each is opened when the start lights begin (so the server times it) and finished with
// its distance at game over. A signed-in player's runs count for the leaderboards; a guest's are opened with the
// guest's id (storage.ts), so their coins can join an account later. A run's coins get to the server as a claim in
// the next save (net/sync.ts), with the run's id when the server opened it.

import { bus, type RunRank } from '../bus';
import { bankedRun, guestId, runOpened } from '../storage';
import { api } from './api';
import { forgetChallenges } from './challenges';
import { forgetLeader } from './leader';
import { currentAccount } from './session';
import type { RaceRunClaim, RaceRunFinish, RaceRunResult } from './types';

interface Run {
  /** Its claim's key (RaceRunClaim). */
  key: string;
  levelId: string;
  /** Set for a guest's run: the guest id it was opened with. */
  guestKey?: string;
  /** The server's id for it, once it has answered (null: offline, or refused). */
  id: number | null;
  opened: Promise<number | null>;
}

/** The latest run, and whether it's still to be finished on the server. */
let latest: Run | null = null;
let running = false;
let last: RunRank | null = null;

/** The server's answer for the latest run, if it came. */
export const lastRunRank = (): RunRank | null => last;

const onServer = (run: Run, id: number): Pick<RaceRunClaim, 'runId' | 'guestKey'> => ({ runId: id, ...(run.guestKey ? { guestKey: run.guestKey } : {}) });

/** What a run's claim says about it on the server: its id there, if the server has answered by now. */
export const runOnServer = (key: string): Pick<RaceRunClaim, 'runId' | 'guestKey'> => (latest?.key === key && latest.id !== null ? onServer(latest, latest.id) : {});

/** The latest run's report, while it's on its way to the server. */
let report: Promise<unknown> | null = null;
/** How long to wait for it (ms): with a connection this bad, what the server knows already has to do. */
const REPORT_WAIT = 6000;

/**
 * Waits until the run that just ended has reached the server, if it's still on its way: for what the server knows about
 * it, such as the levels a challenge can be set on (the ones with a counted run).
 */
export async function runReported(): Promise<void> {
  if (report) await Promise.race([report, new Promise((done) => setTimeout(done, REPORT_WAIT))]);
}

let started = false;

type Finish = Pick<RaceRunFinish, 'distance' | 'coins' | 'bonus' | 'reason'>;

/** Finishes a run on the server; null when it couldn't be counted (offline, or not believable), and for guests, who have no place on the boards. */
function finish(run: Run, f: Finish): Promise<RaceRunResult | null> {
  const sent = send(run, f);
  report = sent;
  void sent.then(() => {
    if (report === sent) report = null;
  });
  return sent;
}

async function send(run: Run, { distance, coins, bonus, reason }: Finish): Promise<RaceRunResult | null> {
  const id = await run.opened;
  if (id === null) return null;
  try {
    const res = await api.finishRun(id, { distance, coins, bonus, reason, ...(run.guestKey ? { guestKey: run.guestKey } : {}) });
    if (run.guestKey || !currentAccount()) return null;
    if (res.newBest) forgetLeader(run.levelId);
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
  bus.on('game:runstart', ({ key, levelId, carId, test }) => {
    last = null;
    latest = null;
    // Test drives from the level editor aren't runs.
    running = !test;
    if (test) return;
    const guestKey = currentAccount() ? undefined : guestId();
    const run: Run = {
      key,
      levelId,
      guestKey,
      id: null,
      opened: api.startRun({ levelId, carId, ...(guestKey ? { guestKey } : {}) }).then(
        (r) => {
          run.id = r.runId;
          runOpened(key, onServer(run, r.runId));
          return r.runId;
        },
        () => null, // offline: it isn't on the leaderboards, and its coins count as an offline run's
      ),
    };
    latest = run;
  });
  // Leaving a run part-way: it never finishes (the server forgets it after a while), unless it had ended once and been
  // carried on since for coins (game:offer): then it counts as it stood there, as its claim has it. The game shows
  // nothing about it: the player has moved on.
  const leave = () => {
    const claim = running && latest ? bankedRun(latest.key) : null;
    running = false;
    if (latest && claim) void finish(latest, claim);
  };
  bus.on('ui:restart', leave);
  bus.on('ui:title', leave);
  bus.on('game:over', (result) => {
    const run = running ? latest : null;
    running = false;
    if (!run) return;
    void finish(run, result).then((res) => {
      if (!res) return;
      last = { levelId: result.levelId, best: res.best, newBest: res.newBest, rank: res.rank, challenges: res.challenges, wins: res.wins };
      bus.emit('net:runresult', last);
    });
  });
}
