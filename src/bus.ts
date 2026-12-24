// A tiny typed event bus: the bridge between the React UI and the Phaser game.

import type { RecordAhead } from './game/records';
import type { RaceChallengeWin, RaceItem } from './net/types';

/** quit: Save and quit, from the pause menu (the run keeps its coins and distance). */
export type EndReason = 'fuel' | 'wreck' | 'flip' | 'quit';

export interface HudState {
  distance: number;
  /** The player's best on the level (0: none yet). */
  best: number;
  /** The record the run goes for, when it's coming up within the next kilometre (game/records.ts). */
  near: RecordAhead | null;
  coins: number;
  fuel: number; // 0..1
  health: number; // 0..1
  speedKmh: number;
}

export interface Toast {
  id: number;
  text: string;
  kind: 'bonus' | 'warn' | 'info' | 'repair';
}

export interface Lights {
  lit: number; // how many lamps are on (0-3)
  green: boolean; // all three green: go!
  show: boolean;
  /** Green, and the car takes off with its wheels spinning (game/takeoff.ts). */
  takeOff?: boolean;
}

export interface RunResult {
  reason: EndReason;
  levelId: string;
  carId: string;
  bike: boolean; // a motorcycle (the run ends differently: the rider falls off)
  level: string; // level name
  stars: number; // 0-3 for this run
  goals: [number, number, number];
  distance: number;
  best: number;
  newBest: boolean;
  coins: number;
  bonus: number;
  bank: number;
  flips: number;
  bestAir: number;
  /** Driven from the level editor: nothing was saved or counted. */
  test: boolean;
  /** The free run on a level from a shared link (links.ts): to drive it again, the player unlocks it. */
  trial: boolean;
  /** A guest's first run in a browser earns this many coins more (welcome.ts); already in `bank`. */
  welcome: number;
  /** A run for a challenge (levels.ts setChallengeDrive): whose distance it was to beat. */
  challenge: { id: number; rival: string; target: number; endsAt: number } | null;
  /** The leaderboard's record this run passed (someone else's), if it did. */
  beatLeader: { username: string; distance: number } | null;
  /** What the run fell short of: the challenge's distance, or the road's record. */
  ahead: RecordAhead | null;
  /** Times the run was carried on after it ended (game:offer), and the coins that cost; `bank` is after them. */
  continues: number;
  spent: number;
}

/**
 * A run ended (out of fuel, wrecked or flipped over) and can go on for coins (game/continues.ts): the answer is
 * ui:continue or ui:giveup. Its coins are in the bank already, and `bank` counts them.
 */
export interface ContinueOffer {
  reason: Exclude<EndReason, 'quit'>;
  bike: boolean;
  distance: number;
  /** The run's coins and stunt bonus so far. */
  coins: number;
  price: number;
  bank: number;
  /** Times the run has been carried on already: each one doubled the price. */
  continues: number;
  /** What the run is short of (as in RunResult). */
  ahead: RecordAhead | null;
}

/** A run passed the leaderboard's record, or the distance a challenge set. */
export interface Celebration {
  kind: 'leader' | 'challenge';
  /** Whose record or distance it was. */
  username: string;
  distance: number;
}

/** The server's answer for a counted run (signed-in players only). */
export interface RunRank {
  levelId: string;
  best: number;
  newBest: boolean;
  rank: number | null;
  /** Challenges the run won. */
  challenges?: RaceChallengeWin[];
  /** With `challenges`: the player's counted challenge wins after the run (their badges come from it). */
  wins?: number;
}

type Events = {
  'ui:start': void;
  'ui:pause': void;
  'ui:resume': void;
  'ui:restart': void;
  /** Save and quit: the run ends where it is, keeping its coins and distance, and the scene goes back to its start line. */
  'ui:savequit': void;
  'ui:title': void;
  /** Pay for the run on offer (game:offer) and carry on driving. */
  'ui:continue': void;
  /** Turn the offer down: the run is over (game:over). */
  'ui:giveup': void;
  'ui:input': { gas?: boolean; brake?: boolean };
  'ui:mute': boolean;
  'game:hud': HudState;
  'game:toast': Toast;
  'game:lights': Lights;
  /** `key`: the run's claim key (RaceRunClaim). */
  'game:runstart': { key: string; levelId: string; carId: string; test: boolean };
  'game:celebrate': Celebration;
  'game:offer': ContinueOffer;
  'game:over': RunResult;
  'net:runresult': RunRank;
  /** Bought on this device, but the account's coins on the server couldn't pay for it: taken back (net/sync.ts). */
  'net:refused': RaceItem[];
};

type Handler<T> = (payload: T) => void;
type Args<T> = [T] extends [void] ? [] : [T];

class Bus<E> {
  private handlers = new Map<keyof E, Set<Handler<never>>>();

  on<K extends keyof E>(name: K, handler: Handler<E[K]>): () => void {
    let set = this.handlers.get(name);
    if (!set) {
      set = new Set();
      this.handlers.set(name, set);
    }
    set.add(handler as Handler<never>);
    return () => this.off(name, handler);
  }

  off<K extends keyof E>(name: K, handler: Handler<E[K]>): void {
    this.handlers.get(name)?.delete(handler as Handler<never>);
  }

  emit<K extends keyof E>(name: K, ...args: Args<E[K]>): void {
    const set = this.handlers.get(name);
    if (!set) return;
    for (const h of [...set]) (h as Handler<unknown>)(args[0]);
  }
}

export const bus = new Bus<Events>();
