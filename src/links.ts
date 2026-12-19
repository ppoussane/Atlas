// Links that players share: a level (one of the game's, or a player's) and, after a run, the distance it reached.
// A link is an ordinary address inside the game, like https://charehco.ir/jaddeh/l/u12?d=1500, so an installed game
// opens it itself: Android hands addresses inside an installed web app's scope to that app, and the store apps can
// claim them with app links (the server publishes /.well-known/assetlinks.json once ANDROID_PACKAGE is set). In a
// browser the game shows the level with the ways to get the app, or to play it right there (ui/SharedLink.tsx).
//
// Whoever opens a link may drive its level once for free on that device, even a locked one: a taste before
// unlocking it. The run counts like any other (coins, best distance); the level isn't theirs afterwards.

import { GAME_TITLE } from './config';
import { t } from './i18n';

/** Where the game lives for the people a link is sent to. App store builds aren't served from it, so they use this. */
const SITE = 'https://charehco.ir/jaddeh/';

const nativeApp = (): boolean => typeof window !== 'undefined' && !!(window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.();

/**
 * Running as an installed app (from the home screen, or the store app) rather than in a browser tab. Read once at
 * the start, before anything goes full screen.
 */
export const installed: boolean = (() => {
  if (typeof window === 'undefined') return false;
  if (nativeApp() || (navigator as { standalone?: boolean }).standalone) return true;
  try {
    return ['fullscreen', 'standalone', 'minimal-ui'].some((mode) => window.matchMedia(`(display-mode: ${mode})`).matches);
  } catch {
    return false;
  }
})();

/** The game's address for links: this site's (the dev server's in development), or the public one in an app build. */
export function gameBase(): string {
  if (nativeApp() || !/^https?:$/.test(location.protocol)) return SITE;
  return new URL(import.meta.env.BASE_URL, location.origin).href;
}

/** A link to a level; `distance`: a run's result, shown to whoever opens it as the one to beat. */
export function levelLink(levelId: string, distance?: number, base = gameBase()): string {
  const url = new URL(`l/${encodeURIComponent(levelId)}`, base);
  if (distance && distance > 0) url.searchParams.set('d', String(Math.floor(distance)));
  return url.href;
}

export interface OpenedLink {
  levelId: string;
  /** The distance the sender reached, when they shared a run. */
  distance: number | null;
}

/** The level link the game was opened with, or null. */
export function readOpenedLink(at: { pathname: string; search: string } = location, base: string = import.meta.env.BASE_URL): OpenedLink | null {
  if (!at.pathname.startsWith(base)) return null;
  const m = /^l\/([A-Za-z0-9_-]{1,40})\/?$/.exec(at.pathname.slice(base.length));
  if (!m) return null;
  const d = Number(new URLSearchParams(at.search).get('d'));
  return { levelId: m[1], distance: Number.isInteger(d) && d > 0 && d < 1_000_000 ? d : null };
}

/** Puts the game's own address back once a link is read, so reloading starts the game as usual. */
export function forgetOpenedLink(): void {
  try {
    history.replaceState(null, '', import.meta.env.BASE_URL);
  } catch {
    // not allowed here: the address just stays
  }
}

/** The app in the stores. Empty until it is published there: the buttons say "soon" meanwhile. */
export const STORES: readonly { id: 'bazaar' | 'myket'; name: string; url: string }[] = [
  { id: 'bazaar', name: 'Cafe Bazaar', url: '' },
  { id: 'myket', name: 'Myket', url: '' },
];

// ---------------------------------------------------------------- the free run from a link

const TRIALS_KEY = 'road-atlas.trials';

function trials(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(TRIALS_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Whether this device still has its free run on a level from a link. Without storage there's none to keep track of. */
export function hasTrial(levelId: string): boolean {
  try {
    localStorage.getItem(TRIALS_KEY);
  } catch {
    return false;
  }
  return !trials().includes(levelId);
}

/** Uses up the free run (when it starts, so leaving it part-way uses it too). */
export function spendTrial(levelId: string): void {
  try {
    localStorage.setItem(TRIALS_KEY, JSON.stringify([levelId, ...trials().filter((id) => id !== levelId)].slice(0, 200)));
  } catch {
    // storage blocked: hasTrial already said no
  }
}

// ---------------------------------------------------------------- sharing

export type Shared = 'shared' | 'copied' | 'cancelled' | 'failed';

/** Shares a message and link through the phone's share sheet, or copies them where there is none. */
export async function share(text: string, url: string): Promise<Shared> {
  const nav = navigator as Navigator & { share?: (data: ShareData) => Promise<void>; canShare?: (data: ShareData) => boolean };
  const data: ShareData = { title: t(GAME_TITLE), text, url };
  if (nav.share && (!nav.canShare || nav.canShare(data))) {
    try {
      await nav.share(data);
      return 'shared';
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled';
      // not allowed here (some web views): copy instead
    }
  }
  return (await copy(`${text}\n${url}`)) ? 'copied' : 'failed';
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // no clipboard access: try the old way
  }
  try {
    const box = document.createElement('textarea');
    box.value = text;
    box.setAttribute('readonly', '');
    box.style.cssText = 'position:fixed;top:0;opacity:0';
    document.body.appendChild(box);
    box.select();
    const ok = document.execCommand('copy');
    box.remove();
    return ok;
  } catch {
    return false;
  }
}
