// Extras from the server while the games are being tested (GET /api/race/perks). For now: an admin who is
// signed in to the admin panel gets their wallet topped up, to try every vehicle, upgrade and level.
import { loadSave, writeSave } from '../storage';
import { api } from './api';
import { reloaded } from './sync';

export async function applyPerks(): Promise<void> {
  let testCoins = 0;
  try {
    ({ testCoins } = await api.perks());
  } catch {
    return; // offline, or the server doesn't know this browser's admin
  }
  if (testCoins > loadSave().bank) {
    writeSave({ bank: testCoins });
    reloaded();
  }
}
