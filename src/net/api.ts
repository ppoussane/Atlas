import { lang, t } from '../i18n';
import { currentAccount, type Account } from './session';
import type {
  AccountSettings,
  AuthOptions,
  CodeChannel,
  CodeSent,
  ForgotPasswordRequest,
  GoogleSignIn,
  PasswordChange,
  RaceBoard,
  RaceChallenge,
  RaceChallengeCreate,
  RaceChallengeLevels,
  RaceChallengeList,
  RaceChallengePlayers,
  RaceCreatorProfile,
  RaceLevelCreate,
  RaceLevelInfo,
  RaceLevelList,
  RaceLevelReport,
  RaceLevelSort,
  RaceLevelUnlock,
  RaceLevelUnlocked,
  RaceLevelUpdate,
  RaceNotificationList,
  RaceNotificationsRead,
  RaceNotificationsUnread,
  RacePerks,
  RacePushKey,
  RacePushRemove,
  RacePushSubscription,
  RacePurchase,
  RacePurchaseResult,
  RaceReportCreate,
  RaceReportSent,
  RaceRunFinish,
  RaceRunResult,
  RaceRunStart,
  RaceRunStarted,
  RaceSavePut,
  RaceSaveResponse,
  RaceSaveResult,
  RaceStoreInfo,
  RegisterRequest,
  VerifyRequest,
} from './types';

/**
 * The games server's API. The game is normally served by that server (at /race/), so requests go to the
 * same address; a build for an app store would set VITE_API_URL to the server instead.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? '';

/** This game, as sign-ups name it to the server (accounts are shared with Tarkib). */
const GAME = 'jaddeh';

export class ApiFailure extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    /** The rest of the error body (e.g. the server's copy on a save conflict). */
    readonly body: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** True when the server couldn't be reached at all (offline, or no server in development). */
export const isOffline = (e: unknown): boolean => e instanceof ApiFailure && e.status === 0;

async function call<T>(method: string, path: string, body?: unknown, opts: { timeoutMs?: number; token?: string | null; keepalive?: boolean } = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs ?? 8000);
  const token = opts.token !== undefined ? opts.token : (currentAccount()?.token ?? null);
  try {
    const res = await fetch(`${BASE}/api${path}`, {
      method,
      headers: {
        // The server answers with messages in the game's language.
        'Accept-Language': lang,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
      keepalive: opts.keepalive,
    });
    const text = await res.text();
    // A proxy in front with nothing behind it (the Vite dev server without the games server, a restart).
    if (!text && res.status >= 500) throw new ApiFailure(0, 'offline', t("Can't reach the server right now."));
    let data: unknown = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      // The Vite dev server without the games server answers with a page or a proxy error.
      throw new ApiFailure(res.ok || res.status >= 500 ? 0 : res.status, 'bad_response', t("Can't reach the server right now."));
    }
    if (!res.ok) {
      const err = (data ?? {}) as Record<string, unknown>;
      throw new ApiFailure(res.status, String(err.error ?? 'error'), String(err.message ?? t('Request failed ({status}).', { status: res.status })), err);
    }
    return data as T;
  } catch (e) {
    if (e instanceof ApiFailure) throw e;
    throw new ApiFailure(0, 'offline', t("Can't reach the server. Check your connection."));
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  /** Signs in with a username and password. `passwordReset`: it's a password an admin set, so the player should pick their own. */
  login: (login: string, password: string): Promise<Account & { passwordReset?: boolean }> =>
    call<Account & { passwordReset?: boolean }>('POST', '/auth/login', { login, password }, { token: null }),
  /**
   * Makes an account with a username and a password (and a mobile number, if the player gives one). The server notes
   * it was made in Jaddeh, for the admin panel; so do the sign-ups with a code or Google below.
   */
  register: (req: RegisterRequest): Promise<Account> => call<Account>('POST', '/auth/register', { ...req, game: GAME }, { token: null }),
  /** Asks the admins for a new password, to be sent to the number in the request. */
  forgotPassword: (req: ForgotPasswordRequest): Promise<{ ok: true }> => call<{ ok: true }>('POST', '/auth/forgot', req, { token: null }),
  /** The signed-in player's mobile number and password settings. */
  account: (): Promise<AccountSettings> => call<AccountSettings>('GET', '/account'),
  /** Adds, changes or (null) removes the player's mobile number. */
  setPhone: (phone: string | null): Promise<AccountSettings> => call<AccountSettings>('PUT', '/account/phone', { phone }),
  /** A new password; the account is signed out everywhere else. */
  changePassword: (req: PasswordChange): Promise<AccountSettings> => call<AccountSettings>('PUT', '/account/password', req),
  logout: (token: string): Promise<unknown> => call('POST', '/auth/logout', undefined, { token, timeoutMs: 4000 }),
  getSave: (): Promise<RaceSaveResponse> => call<RaceSaveResponse>('GET', '/race/save'),
  putSave: (save: RaceSavePut, keepalive = false): Promise<RaceSaveResult> => call<RaceSaveResult>('PUT', '/race/save', save, { keepalive }),
  startRun: (start: RaceRunStart): Promise<RaceRunStarted> => call<RaceRunStarted>('POST', '/race/runs', start, { timeoutMs: 5000 }),
  finishRun: (runId: number, finish: RaceRunFinish): Promise<RaceRunResult> => call<RaceRunResult>('POST', `/race/runs/${runId}/finish`, finish),
  perks: (): Promise<RacePerks> => call<RacePerks>('GET', '/race/perks', undefined, { timeoutMs: 5000 }),
  leaderboard: (levelId: string, limit = 50): Promise<RaceBoard> => call<RaceBoard>('GET', `/race/leaderboard/${encodeURIComponent(levelId)}?limit=${limit}`),

  /** The ways to sign in the server offers besides email and password (Google, texted codes). */
  authOptions: (): Promise<AuthOptions> => call<AuthOptions>('GET', '/auth/options', undefined, { token: null, timeoutMs: 6000 }),
  /** Texts a one-time sign-in code. */
  sendCode: (channel: CodeChannel, to: string): Promise<CodeSent> => call<CodeSent>('POST', '/auth/code', { channel, to }, { token: null, timeoutMs: 15000 }),
  /** Signs in with the code (or signs up, with a username). */
  verifyCode: (req: VerifyRequest): Promise<Account> => call<Account>('POST', '/auth/verify', { ...req, game: GAME }, { token: null }),
  /** Signs in with Google's code (or signs up, with the ticket and a username). The server asks Google first, which can take a while. */
  googleSignIn: (req: GoogleSignIn): Promise<Account> => call<Account>('POST', '/auth/google', { ...req, game: GAME }, { token: null, timeoutMs: 20000 }),

  levels: (sort: RaceLevelSort, offset = 0, limit = 30): Promise<RaceLevelList> => call<RaceLevelList>('GET', `/race/levels?sort=${sort}&offset=${offset}&limit=${limit}`),
  level: (id: string): Promise<RaceLevelInfo> => call<RaceLevelInfo>('GET', `/race/levels/${encodeURIComponent(id)}`),
  /** A level maker's profile: who they are, and their listed levels best rated first. */
  creator: (id: number): Promise<RaceCreatorProfile> => call<RaceCreatorProfile>('GET', `/race/creators/${id}`),
  challenges: (): Promise<RaceChallengeList> => call<RaceChallengeList>('GET', '/race/challenges'),
  challengeLevels: (): Promise<RaceChallengeLevels> => call<RaceChallengeLevels>('GET', '/race/challenges/levels'),
  /** Players whose usernames match what the player typed, to pick a rival from (from PLAYER_SEARCH_MIN letters). */
  findPlayers: (q: string): Promise<RaceChallengePlayers> =>
    call<RaceChallengePlayers>('GET', `/race/challenges/players?q=${encodeURIComponent(q)}`, undefined, { timeoutMs: 6000 }),
  /**
   * Sends a challenge. It waits longer than most requests: on a phone, a connection left idle while the player typed may
   * have to be replaced first.
   */
  sendChallenge: (body: RaceChallengeCreate): Promise<RaceChallenge> => call<RaceChallenge>('POST', '/race/challenges', body, { timeoutMs: 20000 }),
  answerChallenge: (id: number, action: 'accept' | 'decline' | 'cancel'): Promise<RaceChallenge> => call<RaceChallenge>('POST', `/race/challenges/${id}/${action}`),
  /**
   * The player's latest notifications (the server first ends what time has ended in their challenges). `reports=1`: this
   * game knows about answers to bug reports, which the server keeps from older ones.
   */
  notifications: (): Promise<RaceNotificationList> => call<RaceNotificationList>('GET', '/race/notifications?reports=1'),
  /** The player has seen their notifications up to `upTo`. */
  readNotifications: (upTo: number): Promise<RaceNotificationsUnread> =>
    call<RaceNotificationsUnread>('POST', '/race/notifications/read', { upTo, reports: true } satisfies RaceNotificationsRead),
  /** Reports a bug: an admin's answer comes back as a notification. */
  reportBug: (report: RaceReportCreate): Promise<RaceReportSent> => call<RaceReportSent>('POST', '/race/reports', report, { timeoutMs: 15000 }),
  pushKey: (): Promise<RacePushKey> => call<RacePushKey>('GET', '/race/push', undefined, { token: null }),
  pushOn: (subscription: RacePushSubscription): Promise<unknown> => call('POST', '/race/push', subscription),
  pushOff: (endpoint: string): Promise<unknown> => call('POST', '/race/push/remove', { endpoint } satisfies RacePushRemove, { token: null }),
  createLevel: (level: RaceLevelCreate): Promise<RaceLevelInfo> => call<RaceLevelInfo>('POST', '/race/levels', level),
  updateLevel: (id: string, change: RaceLevelUpdate): Promise<RaceLevelInfo> => call<RaceLevelInfo>('PUT', `/race/levels/${encodeURIComponent(id)}`, change),
  /** Buys a player's level at the price the player was shown (409 price_changed if it's no longer that). */
  unlockLevel: (id: string, price: number): Promise<RaceLevelUnlocked> =>
    call<RaceLevelUnlocked>('POST', `/race/levels/${encodeURIComponent(id)}/unlock`, { price } satisfies RaceLevelUnlock),
  rateLevel: (id: string, stars: number): Promise<RaceLevelInfo> => call<RaceLevelInfo>('POST', `/race/levels/${encodeURIComponent(id)}/rate`, { stars }),
  /** Something about a player's level is inappropriate (guests can say so too). */
  reportLevel: (id: string, report: RaceLevelReport): Promise<unknown> => call('POST', `/race/levels/${encodeURIComponent(id)}/report`, report, { timeoutMs: 15000 }),

  store: (): Promise<RaceStoreInfo> => call<RaceStoreInfo>('GET', '/race/store', undefined, { timeoutMs: 6000 }),
  /** The server checks the purchase with the store before adding the coins, which can take a while. */
  purchase: (purchase: RacePurchase): Promise<RacePurchaseResult> => call<RacePurchaseResult>('POST', '/race/purchases', purchase, { timeoutMs: 30000 }),
};
