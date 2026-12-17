// What a notification says, for the game's list and pop-ups (ui/Notifications.tsx) and for the alerts the server
// sends to players' phones (server/src/push.ts). Kept free of the browser so the server can use it too.

import { CHALLENGE_HOURS } from './challengeRules';
import type { RaceNotification } from './types';

/**
 * The sentence for a notification: an English text, which the Persian tables translate (they are keyed by it), with
 * places for the other player's {name} and the {level}, and the numbers for its other places.
 */
export function noteWords(n: Pick<RaceNotification, 'kind' | 'mine' | 'theirs' | 'flag'>): { text: string; vars: Record<string, number> } {
  const mine = n.mine ?? 0;
  const theirs = n.theirs ?? 0;
  switch (n.kind) {
    case 'challenge_received':
      return { text: '{name} challenged you: beat {n} m in {level}.', vars: { n: theirs } };
    case 'challenge_accepted':
      return { text: '{name} accepted your challenge in {level}: they have {h} hours to beat your {n} m.', vars: { h: CHALLENGE_HOURS, n: mine } };
    case 'challenge_declined':
      return { text: '{name} said no to your challenge in {level}.', vars: {} };
    case 'challenge_expired':
      return { text: "{name} didn't answer your challenge in {level}.", vars: {} };
    case 'challenge_beaten':
      return { text: '{name} beat your {n} m in {level} with {m} m and won the challenge.', vars: { n: mine, m: theirs } };
    case 'challenge_held':
      return { text: "{name} couldn't beat your {n} m in {level} in time. You won the challenge!", vars: { n: mine } };
    case 'challenge_missed':
      return { text: "Time's up: {name}'s {n} m in {level} stood, so they won the challenge.", vars: { n: theirs } };
    case 'record_beaten':
      return n.flag
        ? { text: '{name} took the {level} record from you: {m} m against your {n} m.', vars: { m: theirs, n: mine } }
        : { text: '{name} broke your record in {level}: {m} m against your {n} m.', vars: { m: theirs, n: mine } };
  }
}

/**
 * Whether a notification also goes to the player's phone: challenges, and a level's record taken from them.
 * Someone going past their best without taking the record only shows in the game, so players near the top of a
 * busy level don't get one alert after another.
 */
export const pushWorthy = (n: Pick<RaceNotification, 'kind' | 'flag'>): boolean => n.kind !== 'record_beaten' || n.flag;
