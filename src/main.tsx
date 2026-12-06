import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import './styles.css';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { recoverPurchases } from './net/coins';
import { startLevels } from './net/levels';
import { startRunReporting } from './net/runs';
import { applyPerks } from './net/perks';
import { startSync } from './net/sync';

/**
 * Menus are designed to fit a phone held sideways (at least about 350 px tall and 680 wide). On smaller
 * screens they zoom out a little instead of scrolling.
 */
function fitMenus(): void {
  const h = window.innerHeight;
  const w = window.innerWidth;
  const zoom = h < 560 ? Math.min(1, h / 350, w / 680) : 1;
  document.documentElement.style.setProperty('--ui-zoom', String(Math.max(0.68, Math.round(zoom * 1000) / 1000)));
}
fitMenus();
window.addEventListener('resize', fitMenus);

// The game draws text onto canvases, so wait for the font before starting.
async function boot() {
  try {
    await Promise.all([document.fonts.load('700 24px Fredoka'), document.fonts.load('600 24px Fredoka')]);
  } catch {
    // Fall back to the system font if loading fails.
  }
  // Accounts: keep a signed-in player's progress in step with the server, and send runs to the leaderboards.
  startSync();
  startRunReporting();
  // The players' levels this player made or bought, so the game can drive them (net/levels.ts).
  startLevels();
  // Coins paid for in the store app whose purchase never reached the server (net/coins.ts).
  void recoverPurchases();
  // An admin testing the game gets plenty of coins (net/perks.ts).
  void applyPerks();
  createRoot(document.getElementById('root')!).render(<App />);
}

void boot();

// Installed on a phone, the game starts without a connection too (public/sw.js). Browsers allow this on HTTPS only.
// The Android app (the "app" build) has the game's files inside it, so it needs no service worker.
if (import.meta.env.PROD && import.meta.env.MODE !== 'app' && 'serviceWorker' in navigator && window.isSecureContext) {
  window.addEventListener('load', () => void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => undefined));
}
