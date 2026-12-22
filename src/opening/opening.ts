// The opening: the game's picture over the whole screen, with its name and what it's about. It's written in index.html,
// so it's there from the first moment, while the game loads behind it. This takes it away once the game is ready.

import { bus } from '../bus';

/** How long it stays when the game is opened (ms from when it came up): enough to look at it and read the line. */
const STAY = 2400;
/** Without the race on the screen by then (a browser that can't draw it, say), the menus come up all the same (ms). */
const GIVE_UP = 8000;
/** It fades away over this long (ms; .opening in index.html). */
const FADE = 450;
/** Set once it was shown in this tab: reloading the game, for another language say, shows it only while it loads. */
const SHOWN_KEY = 'road-atlas.opened';

function shownBefore(): boolean {
  try {
    const before = sessionStorage.getItem(SHOWN_KEY) !== null;
    sessionStorage.setItem(SHOWN_KEY, '1');
    return before;
  } catch {
    return false; // storage blocked
  }
}

/**
 * Takes the opening away once the race is drawn behind it. `stay`: it's kept up long enough to read, unless the player
 * taps it or presses a key (off for a level's link or an alert: they were opened for something).
 */
export function closeOpening(stay: boolean): void {
  const opening = document.getElementById('opening');
  if (!opening) return;
  let until = shownBefore() || !stay ? 0 : Infinity;
  let ready = false;
  let timer = 0;

  const close = () => {
    if (!ready) return;
    window.clearTimeout(timer);
    const left = until - performance.now();
    if (left > 0) {
      timer = window.setTimeout(close, left);
      return;
    }
    ready = false; // only once
    opening.classList.add('opening-gone');
    window.setTimeout(() => {
      opening.remove();
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('keyup', onKey, true);
    }, FADE);
  };
  const skip = () => {
    until = 0;
    close();
  };
  // The menu behind waits for keys already (Start driving has the focus): one meant for the opening isn't for it.
  const onKey = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.altKey || e.metaKey || /^F\d/.test(e.key)) return; // the browser's own
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.type === 'keydown') skip();
  };
  opening.addEventListener('click', skip);
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKey, true);

  const drawn = () => {
    off();
    window.clearTimeout(timer);
    // Set up now; on the screen by the frame after next.
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const cameUp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? performance.now();
        until = Math.min(until, cameUp + STAY);
        ready = true;
        close();
      }),
    );
  };
  const off = bus.on('game:hud', drawn);
  timer = window.setTimeout(drawn, GIVE_UP);
}
