// The Road Atlas part of the game server's API, shared by the game and the server (server/src/routes/race.ts).
// Accounts belong to the whole platform: GET /api/auth/options, POST /api/auth/register, /api/auth/login,
// /api/auth/forgot, /api/auth/code, /api/auth/verify, /api/auth/google and /api/auth/logout, and the account
// settings at /api/account (see games/match3/src/content/types.ts), so one account works in every game.
//
// GET  /api/race/save                           -> RaceSaveResponse
// PUT  /api/race/save            RaceSavePut     -> RaceSaveResult     (409 save_conflict: RaceSaveConflict)
// POST /api/race/runs            RaceRunStart    -> RaceRunStarted     (guests too, with their guest id)
// POST /api/race/runs/:id/finish RaceRunFinish   -> RaceRunResult      (422 implausible_run)
// GET  /api/race/leaderboard/:levelId?limit=50   -> RaceBoard
// GET  /api/race/perks                          -> RacePerks
//
// Coins are the server's: it doesn't take a save's own coin number. It counts the coins of the runs a save brings
// (RaceRunClaim) and charges whatever the save brings that costs coins (RaceItem): see net/wallet.ts.
//
// Players' levels (ids "u12"; see game/userLevels.ts):
// GET  /api/race/levels?sort=top|new|mine&offset=0&limit=30 -> RaceLevelList   (anyone; mine: signed in)
// GET  /api/race/levels/:id                     -> RaceLevelInfo
// POST /api/race/levels           RaceLevelCreate -> RaceLevelInfo     (signed in; other players see it once an admin
//                                                     has approved it, see RaceLevelInfo.status)
// PUT  /api/race/levels/:id       RaceLevelUpdate -> RaceLevelInfo     (its creator)
// POST /api/race/levels/:id/unlock RaceLevelUnlock -> RaceLevelUnlocked (coins from the server's copy of the save;
//                                                     409 price_changed with `level` when the price isn't the one seen)
// POST /api/race/levels/:id/rate  RaceLevelRate   -> RaceLevelInfo     (after finishing a run on it)
// POST /api/race/levels/:id/report RaceLevelReport -> 204               (guests too: something about it is inappropriate;
//                                                     an admin checks; 429 past LEVEL_REPORTS_PER_HOUR)
//
// Challenges between players (signed in; rules in net/challengeRules.ts, the game's side in net/challenges.ts):
// GET  /api/race/challenges                      -> RaceChallengeList   (ends what time has ended first)
// GET  /api/race/challenges/levels               -> RaceChallengeLevels (the levels you can set one on)
// GET  /api/race/challenges/players?q=          -> RaceChallengePlayers (rivals whose usernames match, from the 4th letter)
// POST /api/race/challenges   RaceChallengeCreate -> RaceChallenge       (201)
// POST /api/race/challenges/:id/accept|decline   -> RaceChallenge       (the challenged player)
// POST /api/race/challenges/:id/cancel           -> RaceChallenge       (the challenger, until it's accepted)
//
// Notifications (signed in; the game's side in net/notifications.ts):
// GET  /api/race/notifications?reports=1         -> RaceNotificationList (ends what time has ended in challenges first;
//                                                   without reports=1, as games from before bug reports ask, none of the
//                                                   kinds that came since: those games stop working at one they don't know)
// POST /api/race/notifications/read RaceNotificationsRead -> RaceNotificationsUnread
// GET  /api/race/push -> RacePushKey (the key browsers sign up for alerts with; null: this server sends none)
// POST /api/race/push RacePushSubscription -> 204 (alerts on in this browser, for the signed-in player)
// POST /api/race/push/remove RacePushRemove -> 204 (alerts off in this browser; works signed out too)
//
// Bug reports (signed in; an admin answers in the admin panel, and the answer comes back as a notification):
// POST /api/race/reports          RaceReportCreate -> RaceReportSent    (201; 429 past REPORTS_PER_HOUR)
//
// Coins for money (Cafe Bazaar and Myket in-app purchases; see net/store.ts):
// GET  /api/race/store                           -> RaceStoreInfo
// POST /api/race/purchases        RacePurchase    -> RacePurchaseResult (signed in; verified with the store)
//
// Signed-in requests send `Authorization: Bearer <token>`. Errors are JSON { error, message }.

import type { FinishId, PaintChoice } from '../game/car/paints';
import type { UpgradeId } from '../game/car/upgrades';
import type { UserLevelSettings } from '../game/userLevels';
import type { LevelReportReason } from './reportRules';
import type { CoinPack, CoinStore } from './store';

/** A player's progress as the server keeps it: the device save without device settings (sound). */
export interface RaceProgress {
  /** Coins kept between runs. */
  bank: number;
  /** The car class id being driven. */
  selected: string;
  owned: string[];
  /** Upgrade levels per car class id. */
  upgrades: Record<string, Partial<Record<UpgradeId, number>>>;
  /** The level being played. */
  level: string;
  /** Unlocked level ids. */
  levels: string[];
  /** The level unlocked with the player's one free pick (null: not picked yet). The first level is free anyway. */
  freeLevel: string | null;
  /** Best distance per level id (players' levels too), in meters. */
  levelBest: Record<string, number>;
  /** The paint job per car class id (none: the factory paint). */
  paints: Record<string, PaintChoice>;
  /** Paint finishes bought per car class id (gloss comes with every car). */
  finishes: Record<string, FinishId[]>;
}

export interface RaceSaveResponse {
  /** null: nothing saved yet. */
  progress: RaceProgress | null;
  /** Goes up by one with every save; 0 while nothing is saved. */
  revision: number;
  updatedAt: string | null;
}

export interface RaceSavePut {
  /** Its `bank` is only the device's preview: the server keeps its own. */
  progress: RaceProgress;
  /** The revision this progress was based on (0: none). If the server has another one, a different device saved first. */
  revision: number;
  /**
   * Runs whose coins the server hasn't counted yet, oldest first (at most MAX_CLAIMS in net/wallet.ts). Always there, if
   * only empty: games from before the server kept the coins (until 2026-12-24) don't send it, and their `bank` then says
   * what they earned (countOldSave in server/src/race-coins.ts).
   */
  runs: RaceRunClaim[];
  /** Coins without a run to show for them (at most MAX_CARRIED): counted like those of runs the server didn't see. */
  carried: RaceCarryClaim[];
}

/**
 * A run whose coins the device has banked and the server hasn't counted yet. A run the server opened (runId) counts at
 * most what its level's road holds up to where it ended; one it never saw (played offline) also only within the offline
 * allowance (OFFLINE_ALLOWANCE in net/wallet.ts).
 */
export interface RaceRunClaim {
  /** Made by the device for this run: the server counts each key once. */
  key: string;
  /** The server's id for the run, when it was opened there (POST /runs). */
  runId?: number;
  /** A run played as a guest: the guest id it was opened with, which makes it the guest's to bring into an account. */
  guestKey?: string;
  levelId: string;
  carId: string;
  /** Meters from the start line. */
  distance: number;
  /** Coins picked up on the road, and stunt bonuses (flips, air time). */
  coins: number;
  bonus: number;
  reason: RaceEndReason;
  /** From the start lights to the end of the run, on the device's clock. */
  seconds: number;
  /** Where the run had ended each time it was carried on for coins, in meters: what that cost follows (game/continues.ts). */
  continues?: number[];
}

/**
 * Coins the device has banked without a run: a browser guest's welcome bonus (welcome.ts), and what it had from before the
 * server kept the coins.
 */
export interface RaceCarryClaim {
  key: string;
  coins: number;
}

/** A claim that waits for the offline allowance to have room again: `left` coins of it are still to be counted. */
export interface RaceWaiting {
  key: string;
  left: number;
}

/** Something bought with coins on the device. A save brings it; the server charges it then, at the game's price. */
export type RaceItem =
  | { kind: 'car'; car: string; price: number }
  | { kind: 'level'; level: string; price: number }
  /** `level` is the upgrade level this step reaches (1 to 8). */
  | { kind: 'upgrade'; car: string; upgrade: UpgradeId; level: number; price: number }
  | { kind: 'finish'; car: string; finish: FinishId; price: number };

/** The answer to a save: the server's copy, with its coins, and what became of the claims and purchases it brought. */
export interface RaceSaveResult extends RaceSaveResponse {
  /** Keys of the claims the server is done with: counted now or before, or never countable. */
  settled: string[];
  /** The others, not counted in full yet. */
  waiting: RaceWaiting[];
  /** What the save brought that the coins couldn't pay for: not kept. */
  refused: RaceItem[];
}

/** The 409 save_conflict body: the server's copy, to merge with and send again. */
export interface RaceSaveConflict {
  error: 'save_conflict';
  message: string;
  progress: RaceProgress | null;
  revision: number;
  /** As in RaceSaveResult: what the server had counted already of this save's claims (an earlier save's answer got lost). */
  settled: string[];
  waiting: RaceWaiting[];
}

/** quit: the player chose Save and quit in the pause menu. */
export type RaceEndReason = 'fuel' | 'wreck' | 'flip' | 'quit';

export interface RaceRunStart {
  levelId: string;
  carId: string;
  /** A guest (not signed in): a random id the device keeps (32 hex digits), so the run's coins can join an account later. */
  guestKey?: string;
}

export interface RaceRunStarted {
  runId: number;
}

export interface RaceRunFinish {
  /** Meters from the start line. */
  distance: number;
  /** Coins picked up. */
  coins: number;
  /** Stunt bonuses. (Games from before the server kept the coins leave it out, and send them with `coins`.) */
  bonus: number;
  reason: RaceEndReason;
  /** A guest's run: the guest id it was opened with. */
  guestKey?: string;
}

export interface RaceRunResult {
  /** The player's best on this level after this run, in meters (for a guest, this run's distance). */
  best: number;
  newBest: boolean;
  /** Place on the level's leaderboard (players with the same distance share it); null without a distance yet, and for guests. */
  rank: number | null;
  /** Challenges this run won (only when it won some). */
  challenges?: RaceChallengeWin[];
  /** With `challenges`: the player's counted challenge wins after this run (their badges come from it). */
  wins?: number;
}

export interface RaceBoardRow {
  rank: number;
  userId: number;
  username: string;
  distance: number;
  carId: string;
  /** Challenges they've won that count: their badge comes from it (see challengeRules.ts). */
  wins: number;
}

export interface RaceBoard {
  levelId: string;
  rows: RaceBoardRow[];
  /** The signed-in player's row, also when it is below the listed rows; null before their first counted run. */
  me: RaceBoardRow | null;
}

/** Extras while the games are being tested: an admin signed in to the admin panel (its cookie) gets plenty of coins. */
export interface RacePerks {
  /** Coins the wallet is topped up to when the game starts; 0 for everyone else. */
  testCoins: number;
  /** Signed in to the game too: the account's save, topped up by the server. */
  save?: RaceSaveResponse;
}

// ---------------------------------------------------------------- players' levels

export type RaceLevelStatus = 'pending' | 'published' | 'hidden' | 'removed';

export interface RaceLevelInfo {
  /** "u12". */
  id: string;
  name: string;
  creator: { id: number; username: string };
  settings: UserLevelSettings;
  /** Coins to open it. */
  price: number;
  /**
   * pending: waiting for an admin's approval, and only its creator sees it (every new level starts here); published:
   * listed; hidden: by its creator (still open to whoever bought it); removed: by an admin.
   */
  status: RaceLevelStatus;
  /** Average stars (0 while nobody has rated it) and how many players rated it. */
  rating: number;
  ratings: number;
  plays: number;
  unlocks: number;
  createdAt: string;
  /** The viewer made it. */
  mine: boolean;
  /** The viewer may drive it: theirs, or bought. */
  unlocked: boolean;
  /** The viewer's own stars, if they rated it. */
  myRating: number | null;
  /** Coins its creator got from it (shown to the creator only, else 0). */
  earned: number;
  /** Only on the viewer's own hidden levels: an admin unpublished it, so they can't list it again. */
  unpublished?: true;
  /** Along with `unpublished`: an admin didn't approve it, so no other player ever saw it. */
  refused?: true;
}

/** top: best rated first; new: newest first; mine: the viewer's own; bought: the ones the viewer bought. */
export type RaceLevelSort = 'top' | 'new' | 'mine' | 'bought';

export interface RaceLevelList {
  levels: RaceLevelInfo[];
  /** How many levels the list has in all (for paging). */
  total: number;
  /** Only with `sort=mine`: an admin has stopped the viewer from making levels. */
  stopped?: true;
}

/** A player who makes levels, as anyone sees them: GET /api/race/creators/:id (404 creator_not_found). */
/** pending: waiting for an answer; active: the challenged player is trying; the rest have ended. */
export type RaceChallengeStatus = 'pending' | 'active' | 'finished' | 'declined' | 'cancelled' | 'expired';

export interface RaceChallenge {
  id: number;
  levelId: string;
  /** A player's level ("u12"), with what it takes to drive it: the challenged player needn't have bought it. Null for the game's own levels, or a level that was removed. */
  level: RaceLevelInfo | null;
  challenger: { id: number; username: string };
  opponent: { id: number; username: string };
  /** The challenger's best on the level when they sent it: the distance to beat, in meters. */
  target: number;
  status: RaceChallengeStatus;
  createdAt: string;
  acceptedAt: string | null;
  /** pending: when the request lapses; active: when the time to beat the target runs out. */
  endsAt: string;
  finishedAt: string | null;
  /** The challenged player's best counted run on the level since accepting (null: none yet). */
  best: number | null;
  winnerId: number | null;
  /** Whether the win counts towards the winner's total (not when it's past the day's limit; see challengeRules.ts). */
  counted: boolean;
}

export interface RaceChallengeList {
  /** Those still going, and those that ended in the last week, newest first. */
  challenges: RaceChallenge[];
  /** The player's counted challenge wins, all time: their badges come from it. */
  wins: number;
}

export interface RaceChallengeLevel {
  levelId: string;
  /** The player's counted best there: the distance a challenge sets. */
  best: number;
  /** A player's level; null for the game's own. */
  level: RaceLevelInfo | null;
}

export interface RaceChallengeLevels {
  levels: RaceChallengeLevel[];
}

/** Whom to challenge (their id, from a profile, a leaderboard or a suggestion, or their username) and on which level. */
export interface RaceChallengeCreate {
  opponentId?: number;
  username?: string;
  levelId: string;
}

/**
 * GET /api/race/challenges/players?q=: players to suggest as the player types a name (PLAYER_SEARCH_MIN letters at
 * least): an exact name first, then names that start with the letters, then names with them anywhere.
 */
export interface RaceChallengePlayers {
  players: { id: number; username: string }[];
}

/** A challenge a run just won. */
export interface RaceChallengeWin {
  id: number;
  /** The challenger, whose distance it beat. */
  rival: string;
  /** Whether it counts towards the player's total (not when it's past the day's limit). */
  counted: boolean;
}

/**
 * What a notification tells the player who gets it (`actor` is the other player; distances are in meters):
 * - challenge_received: `actor` dares them to beat `theirs` on the level.
 * - challenge_accepted, challenge_declined: `actor` answered their challenge (to beat `mine`).
 * - challenge_expired: `actor` didn't answer their challenge in time.
 * - challenge_beaten: `actor` beat their `mine` with `theirs`, so won the challenge they sent.
 * - challenge_held: `actor`'s time ran out (their best try `theirs`, null for none), so they won the challenge they
 *   sent; `flag`: the win counts towards their badges.
 * - challenge_missed: their time to beat `actor`'s `theirs` ran out (their best try `mine`, null for none).
 * - record_beaten: `actor` went past their best on the level, `mine`, with `theirs`; `flag`: that was the level's record.
 * - report_answered: an admin answered the bug they reported (`report`; there is no `actor`).
 * - level_approved, level_refused: an admin checked the level they made: other players can find it now, or won't see it
 *   (no `actor`).
 */
export type RaceNotificationKind =
  | 'challenge_received'
  | 'challenge_accepted'
  | 'challenge_declined'
  | 'challenge_expired'
  | 'challenge_beaten'
  | 'challenge_held'
  | 'challenge_missed'
  | 'record_beaten'
  | 'report_answered'
  | 'level_approved'
  | 'level_refused';

export interface RaceNotification {
  /** Newer ones have higher ids. */
  id: number;
  kind: RaceNotificationKind;
  actor: { id: number; username: string } | null;
  levelId: string | null;
  /** A player's level, as the player sees it (null for the game's own levels, or one that was removed). */
  level: RaceLevelInfo | null;
  challengeId: number | null;
  mine: number | null;
  theirs: number | null;
  flag: boolean;
  /** report_answered: the player's report (about `levelId`, if it was about a level) and the answer. */
  report: RaceReportAnswer | null;
  createdAt: string;
  read: boolean;
}

export interface RaceNotificationList {
  /** The latest, newest first. */
  notifications: RaceNotification[];
  /** How many the player hasn't read. */
  unread: number;
}

export interface RaceNotificationsRead {
  /** Marks the player's notifications up to this id read. */
  upTo: number;
  /**
   * The game shows answers to bug reports too, and says so for kinds it doesn't know: they're read as well. (Games from
   * before the answers don't send this.)
   */
  reports?: true;
}

export interface RaceNotificationsUnread {
  unread: number;
}

/** The server's public key for alerts by web push (VAPID, base64url); null: this server doesn't send alerts. */
export interface RacePushKey {
  key: string | null;
}

/** A browser where the signed-in player turns alerts on: its PushSubscription (as toJSON() gives it). */
export interface RacePushSubscription {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

/** A browser where alerts go off. */
export interface RacePushRemove {
  endpoint: string;
}

// ---------------------------------------------------------------- reports

/** A bug a player reports: what went wrong, and where (a general topic has neither a level nor a vehicle). */
export interface RaceReportCreate {
  /** One of the game's levels or a player's ("u12"); null: not about a level. */
  levelId: string | null;
  /** The vehicle; null: not about one. */
  carId: string | null;
  /** REPORT_MIN to REPORT_MAX characters (see reportRules.ts). */
  message: string;
}

export interface RaceReportSent {
  id: number;
}

/** A player's level with something inappropriate about it. */
export interface RaceLevelReport {
  reason: LevelReportReason;
  /** What it is, in the player's words (LEVEL_REPORT_MAX characters at most): `other` needs it, the rest may leave it empty. */
  message: string;
}

/** A player's report and the admin's answer, in the notification that tells them about it. */
export interface RaceReportAnswer {
  id: number;
  carId: string | null;
  /** What the player wrote. */
  message: string;
  answer: string;
}

export interface RaceCreatorProfile {
  /** `since`: when they made their account. */
  creator: { id: number; username: string; since: string };
  /** Their listed levels, best rated first (a player has 30 at most). */
  levels: RaceLevelInfo[];
  /** Over those levels: plays, opens, and the average stars from all their ratings. */
  stats: { levels: number; plays: number; unlocks: number; rating: number; ratings: number };
  /** Challenges they've won that count: their badges come from it. */
  wins: number;
}

export interface RaceLevelCreate {
  name: string;
  settings: UserLevelSettings;
  price: number;
}

export interface RaceLevelUpdate {
  name?: string;
  price?: number;
  status?: 'published' | 'hidden';
}

/** After a coin change made on the server: the new save, for the device to take in (see net/sync.ts). */
export interface RaceLevelUnlocked {
  level: RaceLevelInfo;
  save: RaceSaveResponse;
}

export interface RaceLevelRate {
  /** 1 to 5. */
  stars: number;
}

export interface RaceLevelUnlock {
  /** The price the player was shown: the server won't charge another. */
  price: number;
}

// ---------------------------------------------------------------- coins

export interface RaceStoreInfo {
  packs: CoinPack[];
  /** The stores this server can check purchases with (it needs their keys). */
  stores: CoinStore[];
}

export interface RacePurchase {
  store: CoinStore;
  productId: string;
  /** The store's purchase token. */
  purchaseToken: string;
  orderId?: string;
}

export interface RacePurchaseResult {
  /** Coins added by this purchase (0 when it had been counted before). */
  coins: number;
  /** The purchase had been counted already (sent again after a lost answer, say). */
  already: boolean;
  save: RaceSaveResponse;
}

// ---------------------------------------------------------------- signing in

// The accounts are the games server's, shared with Tarkib: these mirror AuthOptions, RegisterRequest, ForgotPasswordRequest,
// AccountSettings, PasswordChange, CodeChannel, CodeSent, VerifyRequest, GoogleSignIn and GoogleUsernameRequired in its
// contract (games/match3/src/content/types.ts in the games repository).

/** Which ways to sign in the server offers (GET /api/auth/options). Username and password are always there. */
export interface AuthOptions {
  /** The OAuth client id for "Continue with Google" (Google Identity Services), or null while it isn't set up. */
  googleClientId: string | null;
  /** Whether codes by text message are on (SMS_SIGN_IN on the server). */
  sms: boolean;
}

/** A new account (POST /api/auth/register): only the username has to be unique. */
export interface RegisterRequest {
  /** 3 to 20 English letters, digits or underscores: shown on the leaderboards. */
  username: string;
  /** 8 characters at least. */
  password: string;
  /** A mobile number, if the player gives one: a forgotten password's new one goes there. Nothing checks it yet. */
  phone?: string | null;
}

/** A forgotten password (POST /api/auth/forgot): an admin sends a new one to `phone`, by hand until the server can text. */
export interface ForgotPasswordRequest {
  username: string;
  phone: string;
}

/** The signed-in player's account settings (GET /api/account; PUT /api/account/phone and /password answer with them too). */
export interface AccountSettings {
  /** Their mobile number as the server keeps it (+98912...), or null. */
  phone: string | null;
  /** Whether a texted code proved the number. Numbers typed in aren't checked yet. */
  phoneVerified: boolean;
  /** False for an account made with a texted code or Google: it sets a password without a current one. */
  hasPassword: boolean;
  /** An admin set the password (after a forgotten-password request): the player should pick their own. */
  passwordReset: boolean;
}

/** A new password (PUT /api/account/password). It signs the account out everywhere else. */
export interface PasswordChange {
  /** Needed when the account has a password. */
  currentPassword?: string;
  /** 8 characters at least. */
  newPassword: string;
}

/** A code sent by text message (SMS) to an Iranian mobile number. */
export type CodeChannel = 'sms';

export interface CodeSent {
  /** The number as the server keeps it (+98912...). */
  to: string;
  /** Sent back with the code to verify it: only the device that asked for the code has it. */
  challenge: string;
  /** Seconds the code works for, and before another one can be sent. */
  expiresIn: number;
  resendIn: number;
}

export interface VerifyRequest {
  channel: CodeChannel;
  to: string;
  code: string;
  /** CodeSent's challenge for this code. */
  challenge: string;
  /** For a new account: the server answers 409 username_required without one (the code still works). */
  username?: string;
}

/**
 * Signing in with Google: first the `code` from Google's sign-in popup, which the server exchanges with Google. A
 * Google account with no account yet gets 409 username_required with a ticket; the player then picks a username and
 * sends `{ ticket, username }`.
 */
export type GoogleSignIn = { code: string } | { ticket: string; username: string };

/** The 409 username_required answer to a new Google account. */
export interface GoogleUsernameRequired {
  error: 'username_required';
  message: string;
  /** Sent back with the username, within 10 minutes (a taken name can be changed and sent again). */
  ticket: string;
  /** The Google account's email address, to show the player. */
  email: string;
}
