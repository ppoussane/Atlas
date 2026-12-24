// What a notification says, for the game's list and pop-ups (ui/Notifications.tsx) and for the alerts the server
// sends to players' phones (server/src/push.ts). Kept free of the browser so the server can use it too.

import { CHALLENGE_HOURS } from './challengeRules';
import type { RaceNotification } from './types';

/** Letters of an admin's answer a pop-up or an alert has room for (the list shows all of it). */
const ANSWER_START = 120;

/** The start of an answer, on one line. */
function start(answer: string): string {
  const line = answer.replace(/\s+/g, ' ').trim();
  const letters = [...line];
  return letters.length <= ANSWER_START
    ? line
    : `${letters
        .slice(0, ANSWER_START - 1)
        .join('')
        .trimEnd()}…`;
}

/**
 * The sentence for a notification: an English text, which the Persian tables translate (they are keyed by it), with
 * places for the other player's {name} and the {level}, and what goes in its other places.
 */
export function noteWords(n: Pick<RaceNotification, 'kind' | 'mine' | 'theirs' | 'flag'> & { report?: { answer: string } | null }): {
  text: string;
  vars: Record<string, number | string>;
} {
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
    case 'report_answered':
      return { text: 'Your bug report was answered: {answer}', vars: { answer: start(n.report?.answer ?? '') } };
    case 'level_approved':
      return { text: 'Your level {level} was approved: other players can find it now.', vars: {} };
    case 'level_refused':
      return { text: "Your level {level} wasn't approved, so only you can drive it.", vars: {} };
    default:
      // A kind from a newer server than this game, which stays on phones as it was installed.
      return { text: 'Update Jaddeh to see this notification.', vars: {} };
  }
}

/**
 * Whether a notification also goes to the player's phone: challenges, what admins answered or decided, and a level's
 * record taken from them.
 * Someone going past their best without taking the record only shows in the game, so players near the top of a
 * busy level don't get one alert after another.
 */
export const pushWorthy = (n: Pick<RaceNotification, 'kind' | 'flag'>): boolean => n.kind !== 'record_beaten' || n.flag;
