// Progress saved on the device. A guest's progress is under GUEST_KEY. A signed-in player's copy is under
// their own key, and net/sync.ts keeps it in step with the server. The sound setting belongs to the device,
// so it stays apart from progress.
//
// Coins are the server's (net/wallet.ts). The device keeps the runs whose coins the server hasn't counted yet
// (claims) and shows a preview: the server's balance, plus those runs, minus what was bought since.

import { FIRST_LEVEL } from './game/levels';
import { NO_UPGRADES, type UpgradeLevels } from './game/car/upgrades';
import { cleanProgress, freshProgress, mergeSave } from './net/progress';
import { activeUserId } from './net/session';
import type { RaceProgress, RaceRunClaim } from './net/types';
import { GUEST_KEY_RE, itemsBetween, itemsCost, previewBank, type KeptCarry, type KeptRun } from './net/wallet';

const GUEST_KEY = 'road-atlas.v1';
/** A guest's runs whose coins no server has counted yet, and the guest's id for opening runs (net/runs.ts). */
const GUEST_CLAIMS_KEY = 'road-atlas.guest-runs';
const GUEST_ID_KEY = 'road-atlas.guest-id';
/** An admin trying the game out as a guest: coins to spend that count nowhere (net/perks.ts). */
const TEST_COINS_KEY = 'road-atlas.test-coins';
const PREFS_KEY = 'road-atlas.prefs';
const accountKey = (userId: number) => `road-atlas.user.${userId}`;

/** What the game reads: the active progress plus the device settings. */
export interface SaveData extends RaceProgress {
  muted: boolean;
}

/** Coins the server hasn't counted yet: runs, and coins without a run to show for them (RaceCarryClaim). */
export interface Claims {
  /** Oldest first. */
  claims: KeptRun[];
  carried: KeptCarry[];
}

/** A signed-in player's progress on this device, and how it stands against the server. */
export interface AccountCopy extends Claims {
  /** Its `bank` is the preview (see previewBank in net/wallet.ts). */
  progress: RaceProgress;
  /** The server's copy as last synced, with the server's coins (null: never synced). */
  base: RaceProgress | null;
  /** The server's revision of `base`. */
  revision: number;
  /** Changed since the last sync (apart from the coins, which are the server's). */
  dirty: boolean;
}

type Raw = Record<string, unknown>;

function read(key: string): Raw | null {
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? (JSON.parse(raw) as unknown) : null;
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : null;
  } catch {
    return null; // unreadable or blocked storage: start fresh
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage can be blocked (private mode); the game still works without it.
  }
}

/** 32 random hex digits: a claim's key, or a guest's id. */
export function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
}

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function readClaims(v: unknown): KeptRun[] {
  if (!Array.isArray(v)) return [];
  return v.filter(
    (c): c is KeptRun =>
      isRaw(c) &&
      typeof c.key === 'string' &&
      typeof c.levelId === 'string' &&
      typeof c.carId === 'string' &&
      typeof c.reason === 'string' &&
      [c.distance, c.coins, c.bonus, c.seconds, c.left ?? 0].every(isNumber) &&
      (c.continues === undefined || (Array.isArray(c.continues) && c.continues.every(isNumber))),
  );
}

function readCarried(v: unknown): KeptCarry[] {
  return Array.isArray(v) ? v.filter((c): c is KeptCarry => isRaw(c) && typeof c.key === 'string' && [c.coins, c.left ?? 0].every(isNumber)) : [];
}

/** More coins than anyone has earned before the server kept them: only the test coins admins got in those days. */
const OLD_COINS_MAX = 2_000_000;

/**
 * The coins earned between `from` (the server's copy, or nothing) and `to` in a copy saved before the server kept the
 * coins: its coins and what they bought. They go along without a run to show for them.
 */
function carriedFrom(from: RaceProgress | null, to: RaceProgress): KeptCarry[] {
  const before = from ?? freshProgress();
  const earned = to.bank - before.bank + itemsCost(itemsBetween(before, mergeSave(before, to)));
  return earned > 0 && earned <= OLD_COINS_MAX ? [{ key: randomKey(), coins: earned }] : [];
}

// ---------------------------------------------------------------- guest

export function guestProgress(): RaceProgress {
  const data = read(GUEST_KEY) ?? {};
  // The first prototype had one track and one best distance, which belongs to the first level.
  const levelBest = (data.levelBest ?? {}) as Record<string, unknown>;
  if (typeof data.best === 'number' && data.best > 0 && levelBest[FIRST_LEVEL] === undefined) {
    data.levelBest = { ...levelBest, [FIRST_LEVEL]: data.best };
  }
  return cleanProgress(data);
}

/** The guest's runs not counted yet. */
export function guestClaims(): Claims {
  const data = read(GUEST_CLAIMS_KEY);
  if (data) return { claims: readClaims(data.claims), carried: readCarried(data.carried) };
  // Saved by a version of the game from before the server kept the coins.
  const out: Claims = { claims: [], carried: carriedFrom(null, guestProgress()) };
  write(GUEST_CLAIMS_KEY, out);
  return out;
}

/** An admin's coins to try the game with, as a guest (0 for everyone else). */
export const testCoins = (): number => {
  const coins = read(TEST_COINS_KEY)?.coins;
  return isNumber(coins) ? coins : 0;
};

export function setGuestProgress(progress: RaceProgress, claims: Claims = guestClaims()): void {
  write(GUEST_CLAIMS_KEY, claims);
  const extra = testCoins();
  const carried = extra > 0 ? [...claims.carried, { key: 'test', coins: extra }] : claims.carried;
  write(GUEST_KEY, { ...progress, bank: previewBank(null, progress, claims.claims, carried) });
}

/** Tops a guest's coins up to `target`, for an admin trying the game out. True when it had fewer. */
export function giveTestCoins(target: number): boolean {
  const missing = target - guestProgress().bank;
  if (missing <= 0) return false;
  write(TEST_COINS_KEY, { coins: testCoins() + missing });
  setGuestProgress(guestProgress());
  return true;
}

/** The id a guest's runs are opened with, so they can join an account later. */
export function guestId(): string {
  try {
    const id = localStorage.getItem(GUEST_ID_KEY);
    if (id && GUEST_KEY_RE.test(id)) return id;
    const made = randomKey();
    localStorage.setItem(GUEST_ID_KEY, made);
    return made;
  } catch {
    return randomKey();
  }
}

/** The guest's progress and runs, to bring into an account (net/sync.ts). The guest then starts again from zero. */
export function takeGuest(): { progress: RaceProgress } & Claims {
  const taken = { progress: guestProgress(), ...guestClaims() };
  try {
    localStorage.removeItem(TEST_COINS_KEY);
  } catch {
    // Blocked storage: there are none.
  }
  setGuestProgress(freshProgress(), { claims: [], carried: [] });
  return taken;
}

// ---------------------------------------------------------------- signed in

export const hasAccountCopy = (userId: number): boolean => read(accountKey(userId)) !== null;

export function accountCopy(userId: number): AccountCopy {
  const data = read(accountKey(userId));
  if (!data) return { progress: freshProgress(), base: null, revision: 0, dirty: false, claims: [], carried: [] };
  const copy: AccountCopy = {
    progress: cleanProgress(data.progress),
    base: data.base ? cleanProgress(data.base) : null,
    revision: typeof data.revision === 'number' ? data.revision : 0,
    dirty: data.dirty === true,
    claims: readClaims(data.claims),
    carried: readCarried(data.carried),
  };
  if (!Array.isArray(data.claims)) {
    // Saved by a version of the game from before the server kept the coins: what was earned since the last sync goes
    // along without its runs. Written straight away, so it keeps one key.
    if (copy.dirty) copy.carried = carriedFrom(copy.base, copy.progress);
    setAccountCopy(userId, copy);
  }
  return copy;
}

export function setAccountCopy(userId: number, copy: AccountCopy): void {
  const bank = previewBank(copy.base, copy.progress, copy.claims, copy.carried);
  write(accountKey(userId), { ...copy, progress: { ...copy.progress, bank } });
}

// ---------------------------------------------------------------- what the game uses

type ChangeListener = () => void;
const changeListeners = new Set<ChangeListener>();

/** Calls `fn` after the signed-in player's progress changes on this device (so it can be synced). */
export function onProgressChange(fn: ChangeListener): () => void {
  changeListeners.add(fn);
  return () => changeListeners.delete(fn);
}

function loadPrefs(): { muted: boolean } {
  const prefs = read(PREFS_KEY);
  if (prefs) return { muted: prefs.muted === true };
  // Older saves kept the sound setting with the progress: move it before the progress is next written.
  const moved = { muted: read(GUEST_KEY)?.muted === true };
  write(PREFS_KEY, moved);
  return moved;
}

/** The progress being played: the signed-in player's copy, or the guest's. */
export function activeProgress(): RaceProgress {
  const id = activeUserId();
  return id === null ? guestProgress() : accountCopy(id).progress;
}

export function loadSave(): SaveData {
  return { ...activeProgress(), muted: loadPrefs().muted };
}

/** Changes the progress being played, and its claims. */
function change(progress: Partial<RaceProgress>, claims: (before: Claims) => Partial<Claims> = () => ({})): void {
  const id = activeUserId();
  if (id === null) {
    const before = guestClaims();
    setGuestProgress(cleanProgress({ ...guestProgress(), ...progress }), { ...before, ...claims(before) });
    return;
  }
  const copy = accountCopy(id);
  setAccountCopy(id, {
    ...copy,
    ...claims(copy),
    progress: cleanProgress({ ...copy.progress, ...progress }),
    dirty: copy.dirty || Object.keys(progress).length > 0,
  });
  for (const l of [...changeListeners]) l();
}

/** Changes the progress being played, and the sound setting. The coins follow from the rest: a `bank` given is ignored. */
export function writeSave(patch: Partial<SaveData>): SaveData {
  const { muted, bank: _bank, ...progress } = patch;
  if (muted !== undefined) write(PREFS_KEY, { muted });
  if (Object.keys(progress).length > 0) change(progress);
  return loadSave();
}

// ---------------------------------------------------------------- the coins of a run

/**
 * The run that ended last, as it was banked, while it may still go on for coins (RaceScene). Its claim stays on the
 * device until the run is over for good, because its coins and what they cost can still change. Only in memory: after a
 * reload the run is over, and its claim goes to the server as it is.
 */
let ended: RaceRunClaim | null = null;

/** Whether a claim has to wait for its run to be over (not to be sent yet). */
export const isOpen = (key: string): boolean => ended?.key === key;

/** The claim of a run that has ended and that the server hasn't counted yet. */
export function bankedRun(key: string): RaceRunClaim | null {
  const id = activeUserId();
  return (id === null ? guestClaims() : accountCopy(id)).claims.find((c) => c.key === key) ?? null;
}

const changeRun = (key: string, patch: Partial<RaceRunClaim>): void => change({}, ({ claims }) => ({ claims: claims.map((c) => (c.key === key ? { ...c, ...patch } : c)) }));

/**
 * Banks a run that has ended: its coins show at once, and go to the server as a claim once the run is over (closeRun).
 * A run that ended before and was carried on is banked again under its key, with all of its coins. `gift`: coins on top
 * (welcome.ts).
 */
export function bankRun(run: RaceRunClaim, progress: Partial<RaceProgress>, gift = 0): SaveData {
  const before = bankedRun(run.key);
  let claim: RaceRunClaim = before?.continues ? { ...run, continues: before.continues } : run;
  if (ended?.key === run.key && !before) {
    // Another tab has sent it meanwhile, and a run counts once: what came since goes in as a run the server didn't see.
    const { runId: _runId, guestKey: _guestKey, ...rest } = run;
    claim = { ...rest, key: randomKey(), coins: run.coins - ended.coins, bonus: run.bonus - ended.bonus };
  }
  ended = run;
  change(progress, ({ claims, carried }) => ({
    claims: [...claims.filter((c) => c.key !== claim.key), claim],
    ...(gift > 0 ? { carried: [...carried, { key: randomKey(), coins: gift }] } : {}),
  }));
  return loadSave();
}

/** Pays for the run to go on from `distance`, where it ended. Null when its claim has gone (another tab sent it). */
export function carryRunOn(key: string, distance: number): SaveData | null {
  const claim = bankedRun(key);
  if (!claim) return null;
  changeRun(key, { continues: [...(claim.continues ?? []), distance] });
  return loadSave();
}

/** The run is over for good: its claim goes to the server with the next save. */
export function closeRun(key: string): void {
  if (!isOpen(key)) return;
  ended = null;
  if (activeUserId() !== null) for (const l of [...changeListeners]) l();
}

/** The server's id for a run (net/runs.ts), when it came after the run was banked. */
export function runOpened(key: string, onServer: Pick<RaceRunClaim, 'runId' | 'guestKey'>): void {
  if (bankedRun(key)) changeRun(key, onServer);
}

export function levelsFor(save: RaceProgress, carId: string): UpgradeLevels {
  return { ...NO_UPGRADES, ...(save.upgrades[carId] ?? {}) };
}
