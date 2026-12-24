// Extras from the server while the games are being tested (GET /api/race/perks). For now: an admin who is signed in to
// the admin panel gets plenty of coins, to try every vehicle, upgrade and level: on the server for the account they
// play with, or on this device only when they play as a guest.
import { giveTestCoins } from '../storage';
import { api } from './api';
import { currentAccount } from './session';
import { reloaded, takeServerSave } from './sync';

export async function applyPerks(): Promise<void> {
  try {
    const { testCoins, save } = await api.perks();
    if (save) takeServerSave(save);
    else if (!currentAccount() && giveTestCoins(testCoins)) reloaded();
  } catch {
    // Offline, or the server doesn't know this browser's admin.
  }
}
