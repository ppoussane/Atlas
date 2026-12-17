/*
 * Jaddeh's service worker: lets the installed game start without a connection, and shows alerts (below).
 * - Built files under assets/ have hashed names and never change: cached on first use.
 * - The game page itself: from the network when online (so new versions arrive at once), the cached copy offline.
 * - Only Jaddeh's own files (this folder, /jaddeh/ on the server) are touched: never the API, Tarkib, the site's
 *   home page or the admin panel. Progress is kept on the device anyway and synced when the connection is back.
 */
const CACHE = 'road-atlas-v1';
const BASE = new URL('./', self.location.href).pathname;
const SHELL = [BASE, `${BASE}manifest.webmanifest`, `${BASE}icons/icon-192.png`, `${BASE}icons/icon-512.png`];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  // Only this game's old caches: Tarkib shares the site and keeps its own.
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('road-atlas-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

async function cacheFirst(request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) cache.put(request, response.clone());
  return response;
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok && !response.redirected) cache.put(BASE, response.clone());
    return response;
  } catch {
    return (await cache.match(BASE)) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return;
  const p = url.pathname.slice(BASE.length);
  if (request.mode === 'navigate') event.respondWith(networkFirst(request));
  else if (p.startsWith('assets/') || p.startsWith('icons/')) event.respondWith(cacheFirst(request));
});

/*
 * Alerts (server/src/push.ts, src/net/push.ts): the player's notifications while the game is closed. With the game in
 * view it shows them itself, popping up over the menus, so the phone doesn't ring over a run. Apple's push service is
 * the exception: it stops the alerts of a site whose pushes show nothing.
 */
self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let alert = {};
      try {
        alert = event.data ? event.data.json() : {};
      } catch {
        alert = { body: event.data ? event.data.text() : '' };
      }
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const inView = windows.find((w) => w.visibilityState === 'visible' && new URL(w.url).pathname.startsWith(BASE));
      const sub = await self.registration.pushManager.getSubscription();
      const apple = !!sub && new URL(sub.endpoint).hostname.endsWith('push.apple.com');
      if (inView && !apple) {
        inView.postMessage({ type: 'jaddeh-alert' });
        return;
      }
      await self.registration.showNotification(alert.title || 'Jaddeh', {
        body: alert.body || '',
        // A newer alert about the same challenge, or the same level's record, replaces the older one.
        ...(alert.tag ? { tag: alert.tag, renotify: true } : {}),
        lang: alert.lang || '',
        dir: alert.dir || 'auto',
        icon: `${BASE}icons/icon-192.png`,
        data: { url: `${BASE}?open=notifications` },
      });
    })(),
  );
});

// A tapped alert opens the notifications list: in the game if it's open, otherwise in a new window.
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const game = windows.find((w) => new URL(w.url).pathname.startsWith(BASE));
      const focused = game ? await game.focus().catch(() => null) : null;
      if (focused) {
        focused.postMessage({ type: 'jaddeh-open-notifications' });
        return;
      }
      await self.clients.openWindow(event.notification.data?.url ?? BASE);
    })(),
  );
});
