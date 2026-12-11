/**
 * Typing on a phone held sideways leaves almost no room: the keyboard covers most of the screen. So while a text box
 * has the cursor (a username and password, a level's name, a rival to challenge), the game turns upright, and back
 * sideways once no box has it.
 *
 * Only the installed app can turn the screen (it runs full screen); in a browser tab the player may turn the phone
 * themselves, and "Turn your phone sideways" stays away while they type. Phones and tablets only.
 *
 * The page carries the class `typing` meanwhile (styles.css: what changes in an upright screen).
 */

/** Input types typed with the phone's keyboard. */
const TYPED = new Set(['text', 'search', 'email', 'tel', 'url', 'password', 'number']);

/** Whether `el` is a box the player types into. */
function isTextBox(el: EventTarget | null): el is HTMLElement {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) return TYPED.has(el.type) && !el.readOnly && !el.disabled;
  return el instanceof HTMLElement && el.isContentEditable;
}

type Turn = 'portrait' | 'landscape';
/** lock() isn't in every browser's types (or every browser: not Safari's). */
type Orientation = ScreenOrientation & { lock?: (o: Turn) => Promise<void> };

export function turnUprightWhileTyping(): void {
  if (!window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
  const root = document.documentElement;
  const orientation = screen.orientation as Orientation | undefined;
  const upright = window.matchMedia('(orientation: portrait)');
  /** The box being typed in, while there is one. */
  let box: HTMLElement | null = null;
  let letGo = 0;
  /** When the screen was last asked to turn: a box may lose the cursor for a moment while it does. */
  let turnedAt = 0;

  const turn = (to: Turn): void => {
    turnedAt = Date.now();
    // Refused in a browser tab: the player turns the phone, or doesn't.
    orientation?.lock?.(to).catch(() => undefined);
  };

  document.addEventListener('focusin', (e) => {
    if (!isTextBox(e.target)) return;
    window.clearTimeout(letGo);
    if (!box) {
      root.classList.add('typing');
      turn('portrait');
    }
    box = e.target;
  });

  document.addEventListener('focusout', (e) => {
    if (!box || !isTextBox(e.target)) return;
    window.clearTimeout(letGo);
    // Going from one box to the next, the cursor leaves the first before it reaches the second: wait a moment.
    letGo = window.setTimeout(done, Math.max(350, turnedAt + 1200 - Date.now()));
  });

  function done(): void {
    if (isTextBox(document.activeElement)) return;
    box = null;
    turn('landscape');
    if (!upright.matches) return void root.classList.remove('typing');
    // "Turn your phone sideways" stays away while the screen turns back (or, in a browser tab, for a moment).
    const off = (): void => {
      upright.removeEventListener('change', off);
      window.clearTimeout(fallback);
      if (!box) root.classList.remove('typing');
    };
    const fallback = window.setTimeout(off, 1500);
    upright.addEventListener('change', off);
  }

  // Turning the screen can take the cursor from the box: give it back.
  upright.addEventListener('change', () => {
    if (box?.isConnected && document.activeElement !== box && Date.now() - turnedAt < 1500) box.focus({ preventScroll: true });
  });
}
