// A guest playing in a browser gets half as many coins again for their first run, once per device: a taste of the
// game to tempt them into getting the app (the game over screen says so, with the stores). Signed-in players and the
// installed game don't get it.

import { installed } from './links';
import { activeUserId } from './net/session';

/** The extra share of a run's coins. */
export const WELCOME_SHARE = 0.5;
const KEY = 'road-atlas.welcome';

/** The extra coins for a run that earned `earned` (0 when it doesn't qualify), counted as given. */
export function takeWelcomeBonus(earned: number): number {
  if (earned <= 0 || installed || activeUserId() !== null) return 0;
  try {
    if (localStorage.getItem(KEY)) return 0;
    localStorage.setItem(KEY, new Date().toISOString());
  } catch {
    return 0; // without storage it couldn't be given only once
  }
  return Math.round(earned * WELCOME_SHARE);
}
