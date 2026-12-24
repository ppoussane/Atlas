// Garage actions: buying cars, choosing one, buying upgrades.
// Each returns the new save, or null if it isn't allowed (e.g. not enough coins). What is bought shows at once;
// the coins go down with it in the device's preview, and the server charges it when the save reaches it
// (net/wallet.ts), taking back what its balance can't pay for.

import { getCar } from './game/car/carData';
import { COLOR_IDS, getFinish, isFactory, type FinishId, type PaintChoice } from './game/car/paints';
import { MAX_LEVEL, upgradeCost, type UpgradeId } from './game/car/upgrades';
import { findLevel, getLevel } from './game/levels';
import { isUserLevelId } from './game/userLevels';
import { levelsFor, loadSave, writeSave, type SaveData } from './storage';

/**
 * Unlocks a level and makes it the one being played: with coins, or as the player's one free pick (`free`),
 * which works on any locked level until it's used.
 */
export function unlockLevel(levelId: string, free = false): SaveData | null {
  const save = loadSave();
  const level = getLevel(levelId);
  if (save.levels.includes(level.id)) return null;
  if (free) {
    if (save.freeLevel !== null) return null;
    return writeSave({ levels: [...save.levels, level.id], level: level.id, freeLevel: level.id });
  }
  if (save.bank < level.price) return null;
  return writeSave({ levels: [...save.levels, level.id], level: level.id });
}

/** Makes a level the one being played: an unlocked one of the game's, or a player's level this player may drive. */
export function selectLevel(levelId: string): SaveData | null {
  const save = loadSave();
  // Players' levels are known to the game (net/levels.ts) only while this player may drive them.
  const allowed = isUserLevelId(levelId) ? findLevel(levelId) !== null : save.levels.includes(levelId);
  if (!allowed) return null;
  return writeSave({ level: levelId });
}

export function buyCar(carId: string): SaveData | null {
  const save = loadSave();
  const { cls } = getCar(carId);
  if (save.owned.includes(cls.id) || save.bank < cls.price) return null;
  return writeSave({ owned: [...save.owned, cls.id], selected: cls.id });
}

export function selectCar(carId: string): SaveData | null {
  const save = loadSave();
  if (!save.owned.includes(carId)) return null;
  return writeSave({ selected: carId });
}

export function buyUpgrade(carId: string, id: UpgradeId): SaveData | null {
  const save = loadSave();
  const { cls } = getCar(carId);
  if (!save.owned.includes(cls.id)) return null;
  const levels = levelsFor(save, cls.id);
  if (levels[id] >= MAX_LEVEL) return null;
  const cost = upgradeCost(cls, levels[id]);
  if (save.bank < cost) return null;
  return writeSave({ upgrades: { ...save.upgrades, [cls.id]: { ...levels, [id]: levels[id] + 1 } } });
}

/** The finishes a vehicle can be painted in: gloss, and the ones bought for it. */
export function finishesFor(save: SaveData, carId: string): FinishId[] {
  return ['gloss', ...(save.finishes[carId] ?? [])];
}

/** Buys a paint finish for an owned vehicle; every colour in it is then free for that vehicle. */
export function buyFinish(carId: string, finish: FinishId): SaveData | null {
  const save = loadSave();
  const { cls } = getCar(carId);
  const f = getFinish(finish);
  if (!save.owned.includes(cls.id) || f.id !== finish || finishesFor(save, cls.id).includes(finish) || save.bank < f.price) return null;
  return writeSave({ finishes: { ...save.finishes, [cls.id]: [...(save.finishes[cls.id] ?? []), finish] } });
}

/** Paints an owned vehicle in a palette colour and a finish it has. */
export function setPaint(carId: string, paint: PaintChoice): SaveData | null {
  const save = loadSave();
  const { cls } = getCar(carId);
  if (!save.owned.includes(cls.id) || !COLOR_IDS.includes(paint.color) || !finishesFor(save, cls.id).includes(paint.finish)) return null;
  const paints = { ...save.paints };
  if (isFactory(paint)) delete paints[cls.id];
  else paints[cls.id] = { color: paint.color, finish: paint.finish };
  return writeSave({ paints });
}