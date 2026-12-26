// Alerts by web push (server/src/push.ts): the player's notifications show on their phone or computer while the game
// is closed. The player turns them on in the notifications list (ui/Notifications.tsx): the browser asks them, then
// gives the game an address at its push service, which the server keeps. The game's service worker (public/sw.js)
// shows the alerts, and opens the list when one is tapped.

import { api } from './api';
import { currentAccount, onAccountChange } from './session';

/** Who turned alerts on in this browser (a user id). Someone else signing in turns them off. */
const OWNER_KEY = 'road-atlas.push-owner';

/**
 * Alerts in this browser:
 * - unsupported: it can't show them (an older browser, the store app, or the game not served as built);
 * - install: an iPhone or iPad, where they work once the game is on the Home Screen;
 * - unavailable: the server sends none;
 * - blocked: the player said no when asked, and only the browser's settings can change that;
 * - off, on.
 */
export type PushState = 'unsupported' | 'install' | 'unavailable' | 'blocked' | 'off' | 'on';

export const canPush = (): boolean =>
  typeof window !== 'undefined' && window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** An iPhone or iPad with the game open in a browser tab: Apple's browsers give alerts to Home Screen apps only. */
function appleTab(): boolean {
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const home = matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
  return apple && !home;
}

function readOwner(): number | null {
  try {
    const v = Number(localStorage.getItem(OWNER_KEY));
    return Number.isInteger(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

function writeOwner(userId: number | null): void {
  try {
    if (userId === null) localStorage.removeItem(OWNER_KEY);
    else localStorage.setItem(OWNER_KEY, String(userId));
  } catch {
    // storage blocked: alerts stay as they are until the next start
  }
}

/** The game's service worker (main.tsx registers it in the built game, on load), or null if there's none. */
async function worker(): Promise<ServiceWorkerRegistration | null> {
  if (!canPush()) return null;
  const now = await navigator.serviceWorker.getRegistration(import.meta.env.BASE_URL);
  if (now?.active) return now;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((done) => setTimeout(() => done(null), 4000))]);
}

let key: Promise<string | null> | null = null;

/** The server's key for alerts (asked once a page). */
function serverKey(): Promise<string | null> {
  key ??= api.pushKey().then(
    (r) => r.key,
    (e: unknown) => {
      key = null;
      throw e;
    },
  );
  return key;
}

const bytes = (b64url: string): Uint8Array<ArrayBuffer> => {
  const s = atob(b64url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
};

const sameKey = (sub: PushSubscription, b64url: string): boolean => {
  const had = sub.options.applicationServerKey;
  const want = bytes(b64url);
  return !!had && had.byteLength === want.length && new Uint8Array(had).every((b, i) => b === want[i]);
};

/** Where alerts stand in this browser for the signed-in player. */
export async function pushState(): Promise<PushState> {
  if (typeof window === 'undefined') return 'unsupported';
  if (appleTab() && !('PushManager' in window)) return 'install';
  const reg = await worker();
  if (!reg) return 'unsupported';
  if (!(await serverKey())) return 'unavailable';
  if (Notification.permission === 'denied') return 'blocked';
  const sub = await reg.pushManager.getSubscription();
  const me = currentAccount()?.user.id ?? null;
  return sub && Notification.permission === 'granted' && me !== null && readOwner() === me ? 'on' : 'off';
}

/** Signs this browser up with its push service (again, if the server's key changed) and tells the server. */
async function signUp(reg: ServiceWorkerRegistration, serverKey: string, userId: number): Promise<void> {
  let sub = await reg.pushManager.getSubscription();
  if (sub && !sameKey(sub, serverKey)) {
    await sub.unsubscribe().catch(() => false);
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(serverKey) });
  const { keys } = sub.toJSON();
  await api.pushOn({ endpoint: sub.endpoint, keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' } });
  writeOwner(userId);
}

/** Turns alerts on. Call it from the player's tap: the browser asks them first, and some ask only then. */
export async function turnPushOn(): Promise<PushState> {
  const permission = await Notification.requestPermission();
  if (permission === 'denied') return 'blocked';
  if (permission !== 'granted') return 'off';
  const account = currentAccount();
  const reg = await worker();
  if (!account || !reg) return 'unsupported';
  const k = await serverKey();
  if (!k) return 'unavailable';
  await signUp(reg, k, account.user.id);
  return 'on';
}

/** Turns alerts off in this browser. */
export async function turnPushOff(): Promise<PushState> {
  writeOwner(null);
  const reg = await worker();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    // Signed out by now, maybe: the address is all the server needs.
    await api.pushOff(sub.endpoint).catch(() => undefined);
    await sub.unsubscribe().catch(() => false);
  }
  return 'off';
}

/**
 * Keeps the server's list right for this browser: at the start (the game's language may have changed, or the
 * browser's address) and when someone signs in or out (alerts were for the player who turned them on).
 */
async function sync(): Promise<void> {
  const owner = readOwner();
  if (owner === null) return;
  const reg = await worker();
  if (!reg) return;
  if (currentAccount()?.user.id !== owner || Notification.permission !== 'granted') {
    await turnPushOff();
    return;
  }
  const k = await serverKey();
  if (k) await signUp(reg, k, owner);
}

let started = false;

/** Starts keeping alerts right (once a page). */
export function startPush(): void {
  if (started || !canPush()) return;
  started = true;
  // One at a time: signing in and out quickly mustn't sign the browser up twice.
  let queue = Promise.resolve();
  const run = () => {
    queue = queue.then(sync).catch(() => undefined);
  };
  run();
  onAccountChange(run);
}

/**
 * Calls `fn` when the service worker has news: 'arrived' (an alert came in while the game is in view, so the game
 * shows it instead) or 'open' (the player tapped one while the game was open).
 */
export function onPushNews(fn: (news: 'arrived' | 'open') => void): () => void {
  if (!canPush()) return () => undefined;
  const listen = (e: MessageEvent) => {
    const type = (e.data as { type?: unknown } | null)?.type;
    if (type === 'jaddeh-alert') fn('arrived');
    else if (type === 'jaddeh-open-notifications') fn('open');
  };
  navigator.serviceWorker.addEventListener('message', listen);
  return () => navigator.serviceWorker.removeEventListener('message', listen);
}

/** Whether the game was opened by tapping an alert (the address says so); the address is put back as usual. */
export function openedFromAlert(): boolean {
  if (typeof window === 'undefined') return false;
  const url = new URL(location.href);
  if (url.searchParams.get('open') !== 'notifications') return false;
  url.searchParams.delete('open');
  history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return true;
}
