import { getBrand, getCar } from '../game/car/carData';
import { getFinish } from '../game/car/paints';
import { UPGRADES } from '../game/car/upgrades';
import { getLevel } from '../game/levels';
import { t } from '../i18n';
import type { RaceItem } from '../net/types';

/** Something bought in the game, as the player knows it. */
function itemName(item: RaceItem): string {
  if (item.kind === 'level') return t(getLevel(item.level).name);
  const model = getCar(item.car);
  const car = `${t(getBrand(model.brand).name)} ${t(model.body.name)}`;
  if (item.kind === 'car') return car;
  const what = item.kind === 'finish' ? t('{finish} paint', { finish: t(getFinish(item.finish).name) }) : t(UPGRADES.find((u) => u.id === item.upgrade)?.name ?? item.upgrade);
  return `${what} (${car})`;
}

/**
 * What the player hears when the server couldn't pay for things with the account's coins, and took them back (net/sync.ts).
 * It takes two devices buying with the same coins, or runs driven offline that the server can't count yet.
 */
export function refusedText(items: RaceItem[]): string {
  const first = itemName(items[0]);
  const item = items.length > 1 ? t('{item} and {n} more', { item: first, n: items.length - 1 }) : first;
  return t("Your account didn't have the coins for {item}: taken back", { item });
}
