import { useEffect, useState, type ReactNode } from 'react';
import { bus, type ContinueOffer, type RunRank, type RunResult } from '../bus';
import { GAME_TITLE } from '../config';
import { COUNTED_WINS_PER_DAY, topBadge } from '../net/challengeRules';
import { getCar } from '../game/car/carData';
import { CONTINUE_PER_KM } from '../game/continues';
import { getLevel } from '../game/levels';
import type { RecordAhead } from '../game/records';
import { isUserLevelId } from '../game/userLevels';
import { isFa, num, setLang, t } from '../i18n';
import { tx } from '../i18n/react';
import { api, ApiFailure } from '../net/api';
import { myLevels, rememberLevel } from '../net/levels';
import { levelLink } from '../links';
import { loadChallenges, markBadgeSeen } from '../net/challenges';
import { lastRunRank } from '../net/runs';
import type { SaveData } from '../storage';
import { SYNC_TEXT, useAccount } from './Account';
import { BADGE_NAMES, BadgeMedal, winsText } from './Badges';
import { timeLeft, useChallenges } from './Challenges';
import { levelName } from './Levels';
import { NotificationsButton } from './Notifications';
import { runShareText, ShareButton } from './Share';
import { StoreButtons } from './SharedLink';
import {
  BikeIcon,
  BugIcon,
  CarIcon,
  CoinIcon,
  FlagIcon,
  FuelIcon,
  GarageIcon,
  GiftIcon,
  HomeIcon,
  MapIcon,
  PlayIcon,
  RestartIcon,
  SaveIcon,
  SoundIcon,
  StarIcon,
  SwordsIcon,
  TrophyIcon,
  UserIcon,
  WrenchIcon,
} from './icons';

/** Between the details on a line (a middle dot; Persian has its comma). */
const SEP = t(' · ');

/** Top-left on the title screen: who is signed in (and whether their progress is saved), or a way to sign in. */
function AccountButton({ onClick }: { onClick: () => void }) {
  const { account, sync } = useAccount();
  return (
    <button className={`pill-btn account-pill ${account ? `sync-${sync}` : ''}`} onClick={onClick} title={SYNC_TEXT[sync]}>
      <UserIcon size={18} />
      <span>{account ? account.user.username : t('Sign in')}</span>
      {account && <i className="sync-dot" aria-label={SYNC_TEXT[sync]} />}
    </button>
  );
}

export function TitleScreen({
  save,
  muted,
  onStart,
  onGarage,
  onLevels,
  onLeaderboard,
  onChallenges,
  onNotifications,
  onAccount,
  onCoins,
  onMute,
  onReport,
}: {
  save: SaveData;
  muted: boolean;
  onStart: () => void;
  onGarage: () => void;
  onLevels: () => void;
  onLeaderboard: () => void;
  onChallenges: () => void;
  onNotifications: () => void;
  onAccount: () => void;
  onCoins: () => void;
  onMute: () => void;
  onReport: () => void;
}) {
  const [first, ...rest] = t(GAME_TITLE).split(' ');
  const car = getCar(save.selected);
  const level = getLevel(save.level);
  const best = save.levelBest[level.id] ?? 0;
  return (
    <div className="overlay overlay-title">
      <div className="title-card">
        <div className="logo">
          <span className="logo-a">{first}</span>
          {rest.length > 0 && <span className="logo-b">{rest.join(' ')}</span>}
        </div>
        <p className="tagline">
          {levelName(level)}
          {SEP}
          {t(level.place)}
        </p>

        <div className="stat-row">
          <div className="stat">
            <span className="stat-label">
              <FlagIcon /> {t('Best here')}
            </span>
            <span className="stat-value">{t('{n} m', { n: best })}</span>
          </div>
          <button className="stat stat-btn" onClick={onCoins} aria-label={t('Coins: get more')}>
            <span className="stat-label">
              <CoinIcon size={16} /> {t('Coins')}
            </span>
            <span className="stat-value">
              {num(save.bank)} <span className="stat-plus">+</span>
            </span>
          </button>
        </div>

        <div className="chip-row">
          <span className="car-chip">
            <MapIcon size={16} /> {levelName(level)}
          </span>
          <span className="car-chip">
            {car.body.kind === 'bike' ? <BikeIcon /> : <CarIcon />} {t(car.body.name)}
          </span>
        </div>

        <button className="btn btn-primary btn-big" onClick={onStart} autoFocus>
          <PlayIcon /> {t('Start driving')}
        </button>
        <div className="btn-row btn-row-even">
          <button className="btn" onClick={onGarage}>
            <GarageIcon /> {t('Garage')}
          </button>
          <button className="btn" onClick={onLevels}>
            <MapIcon /> {t('Levels')}
          </button>
        </div>
        <p className="hint hint-desktop">
          {tx('{right} gas · {left} rear · keys also tilt the car in the air', { right: <kbd>→</kbd>, left: <kbd>←</kbd> })}
        </p>
        <p className="hint hint-touch">{t('Right pedal: gas · Left pedal: rear')}</p>
      </div>
      {/* Top left, clear of the title card: account, notifications, leaderboard, challenges, language; sound and bug reports below them. */}
      <div className="title-corner">
        <div className="title-corner-row">
          <AccountButton onClick={onAccount} />
          <NotificationsButton onClick={onNotifications} />
          <button className="pill-btn" onClick={onLeaderboard} aria-label={t('Leaderboard')}>
            <TrophyIcon size={20} />
            <span className="pill-label">{t('Leaderboard')}</span>
          </button>
          <ChallengesButton onClick={onChallenges} />
          <LanguageButton />
        </div>
        <div className="title-corner-more">
          <SoundSwitch muted={muted} onMute={onMute} />
          <button className="pill-btn" onClick={onReport}>
            <BugIcon size={20} />
            <span>{t('Report a bug')}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/** Turns all of the game's sound on or off. It has its name and a switch, as a bare speaker among the other buttons went unnoticed. */
function SoundSwitch({ muted, onMute }: { muted: boolean; onMute: () => void }) {
  return (
    <button className="pill-btn sound-pill" role="switch" aria-checked={!muted} onClick={onMute}>
      <SoundIcon muted={muted} size={20} />
      <span>{t('Sound')}</span>
      <span className={`switch${muted ? '' : ' on'}`}>
        <i />
      </span>
    </button>
  );
}

/** Top-left on the title screen: challenges, with a badge for what is new (requests, results) since the player looked. */
function ChallengesButton({ onClick }: { onClick: () => void }) {
  const { account } = useAccount();
  const { attention } = useChallenges();
  // Checks for news when the title screen shows (at most once a minute).
  useEffect(() => {
    if (account) loadChallenges(60_000).catch(() => undefined);
  }, [account]);
  return (
    <button className="pill-btn challenges-pill" onClick={onClick} aria-label={attention > 0 ? t('Challenges: {n} new', { n: attention }) : t('Challenges')}>
      <SwordsIcon size={20} />
      <span className="pill-label">{t('Challenges')}</span>
      {attention > 0 && <i className="pill-badge">{num(attention)}</i>}
    </button>
  );
}

/** Switches between English and Persian: each language is named in itself. */
function LanguageButton() {
  return (
    <button className="pill-btn lang-pill" onClick={() => setLang(isFa ? 'en' : 'fa')} aria-label={t('Language')}>
      <span lang={isFa ? 'en' : 'fa'}>{isFa ? 'English' : 'فارسی'}</span>
    </button>
  );
}

/** The server's place for this run, when it comes (signed-in players). */
function useRunRank(levelId: string): RunRank | null {
  const [rank, setRank] = useState<RunRank | null>(() => {
    const last = lastRunRank();
    return last?.levelId === levelId ? last : null;
  });
  useEffect(() => bus.on('net:runresult', (r) => r.levelId === levelId && setRank(r)), [levelId]);
  return rank;
}

/** What the run fell short of (game/records.ts): how far it was to the challenge's distance or the road's record. */
function RecordLeft({ ahead }: { ahead: RecordAhead }) {
  const { kind, left, username: name, distance: n } = ahead;
  return (
    <div className="record-left">
      {kind === 'challenge' ? <SwordsIcon size={16} /> : <TrophyIcon size={16} />}
      {kind === 'challenge'
        ? t("{left} m to {name}'s distance of {n} m", { left, name, n })
        : kind === 'own'
          ? t('{left} m to the record of {n} m (yours)', { left, n })
          : t("{left} m to {name}'s record of {n} m", { left, name, n })}
    </div>
  );
}

/**
 * A run for a challenge: whether it got past the distance, and once the server has counted the run, whether that won
 * the challenge, whether the win counts (the day's limit), the player's count of wins and any new badge.
 */
function ChallengeOutcome({ result, challenge, ranked }: { result: RunResult; challenge: NonNullable<RunResult['challenge']>; ranked: RunRank | null }) {
  const beaten = result.distance > challenge.target;
  const win = ranked?.challenges?.find((c) => c.id === challenge.id);
  // The player's count of wins after the run, and the badge it earned if it's a new one.
  const wins = ranked?.wins ?? null;
  const counted = ranked?.challenges?.filter((c) => c.counted).length ?? 0;
  const badge = wins !== null ? topBadge(wins) : null;
  const fresh = badge && wins !== null && counted > 0 && topBadge(wins - counted) !== badge ? badge : null;
  // Announced here, so the challenges screen doesn't announce it again.
  useEffect(() => {
    if (fresh && wins !== null) markBadgeSeen(wins);
  }, [fresh, wins]);
  if (!beaten) {
    return (
      <div className="challenge-outcome">
        {result.ahead && <RecordLeft ahead={result.ahead} />} <span className="challenge-time">{timeLeft(challenge.endsAt, Date.now())}</span>
      </div>
    );
  }
  return (
    <div className="challenge-outcome challenge-outcome-won">
      <div>
        <SwordsIcon size={18} /> {t("You beat {name}'s {n} m!", { name: challenge.rival, n: challenge.target })}
      </div>
      {win?.counted && wins !== null && (
        <div className="challenge-wins">
          {badge && <BadgeMedal badge={badge} size={22} />} <strong>{t('Challenge won!')}</strong> {winsText(wins)}
        </div>
      )}
      {win?.counted && fresh && <div className="challenge-new-badge">{t('You earned the {badge}!', { badge: BADGE_NAMES[fresh.id] })}</div>}
      {win && !win.counted && (
        <div className="sub">{t("Challenge won, but it doesn't count towards your badges today: up to {k} wins a day, one per rival.", { k: COUNTED_WINS_PER_DAY })}</div>
      )}
      {ranked && !win && <div className="sub">{t("The server didn't count this run for the challenge.")}</div>}
    </div>
  );
}

/** `canSave`: a run whose coins count (Save and quit keeps them); a test drive from the editor just goes to the menu. */
export function PauseMenu({
  muted,
  canSave,
  onResume,
  onRestart,
  onSaveQuit,
  onTitle,
  onMute,
  onReport,
}: {
  muted: boolean;
  canSave: boolean;
  onResume: () => void;
  onRestart: () => void;
  onSaveQuit: () => void;
  onTitle: () => void;
  onMute: () => void;
  onReport: () => void;
}) {
  return (
    <div className="overlay overlay-dim">
      <div className="card">
        <h2>{t('Paused')}</h2>
        <button className="btn btn-primary" onClick={onResume} autoFocus>
          <PlayIcon /> {t('Resume')}
        </button>
        <button className="btn" onClick={onRestart}>
          <RestartIcon /> {t('Restart')}
        </button>
        <button className="btn" onClick={onMute}>
          <SoundIcon muted={muted} /> {muted ? t('Sound off') : t('Sound on')}
        </button>
        <button className="btn" onClick={onReport}>
          <BugIcon size={22} /> {t('Report a bug')}
        </button>
        {canSave ? (
          <button className="btn btn-ghost" onClick={onSaveQuit}>
            <SaveIcon /> {t('Save and quit')}
          </button>
        ) : (
          <button className="btn btn-ghost" onClick={onTitle}>
            <HomeIcon /> {t('Main menu')}
          </button>
        )}
      </div>
    </div>
  );
}

const REASONS: Record<RunResult['reason'], { title: string; icon: ReactNode }> = {
  fuel: { title: t('Out of fuel'), icon: <FuelIcon size={30} /> },
  wreck: { title: t('Wrecked!'), icon: <WrenchIcon size={30} /> },
  flip: { title: t('Flipped over'), icon: <RestartIcon size={30} /> },
  quit: { title: t('Saved'), icon: <SaveIcon size={30} /> }, // (Save and quit goes to the menu instead)
};

/** Whether a challenge can be set on a level: the game's own ones, and players' levels while they're published. */
const canSetChallenge = (levelId: string): boolean => !isUserLevelId(levelId) || myLevels().some((l) => l.id === levelId && l.status === 'published');

/** Whether a link to a level opens it for others: not one of the player's levels that isn't listed (or approved yet). */
const canShare = (levelId: string): boolean => !myLevels().some((l) => l.id === levelId && l.status !== 'published');

/** Stars for a player's level, after a run on it (the server takes them once it has counted a finished run). */
function RateLevel({ levelId }: { levelId: string }) {
  const known = myLevels().find((l) => l.id === levelId);
  const [stars, setStars] = useState<number | null>(known?.myRating ?? null);
  const [state, setState] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  const [message, setMessage] = useState('');
  if (!known || known.mine) return null;

  const rate = async (n: number) => {
    setStars(n);
    setState('busy');
    try {
      let info;
      try {
        info = await api.rateLevel(levelId, n);
      } catch (e) {
        // The run may still be on its way to the server: give it a moment.
        if (!(e instanceof ApiFailure && e.code === 'not_played')) throw e;
        await new Promise((r) => setTimeout(r, 1800));
        info = await api.rateLevel(levelId, n);
      }
      rememberLevel(info);
      setState('done');
    } catch (e) {
      setState('error');
      setMessage(e instanceof ApiFailure ? e.message : t("Couldn't send your stars. Try again."));
    }
  };

  return (
    <div className="rate-level">
      <span>{state === 'done' ? t('Thanks for rating!') : t('Rate “{name}”', { name: known.name })}</span>
      <span className="rate-stars" role="radiogroup" aria-label={t('Your stars')}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={t(n === 1 ? '{n} star' : '{n} stars', { n })} disabled={state === 'busy'} onClick={() => void rate(n)}>
            <StarIcon size={24} filled={stars !== null && n <= stars} />
          </button>
        ))}
      </span>
      {state === 'error' && <small className="form-error">{message}</small>}
    </div>
  );
}

/** After a guest's first run in a browser, with its bonus coins: the game in the stores. */
function GetTheApp() {
  const [soon, setSoon] = useState<string | null>(null);
  return (
    <div className="get-app">
      <p>
        <GiftIcon size={18} /> {t('50% more coins for your first run! Get the app to keep playing:')}
      </p>
      <StoreButtons onSoon={setSoon} />
      {soon && <small role="status">{soon}</small>}
    </div>
  );
}

export function GameOver({
  result,
  onRetry,
  onGarage,
  onTitle,
  onAccount,
  onEditor,
  onLevel,
  onChallenges,
  onChallenge,
}: {
  result: RunResult;
  onRetry: () => void;
  onGarage: () => void;
  onTitle: () => void;
  onAccount: () => void;
  onChallenges: () => void;
  /** Dare another player to beat this player's best on the level just driven. */
  onChallenge: () => void;
  /** After a test drive: back to the level editor. */
  onEditor: () => void;
  /** After the free run on a level from a link: back to that level, to unlock it. */
  onLevel: () => void;
}) {
  const reason =
    result.bike && result.reason === 'flip' ? { title: t('Rider down!'), icon: REASONS.flip.icon } : REASONS[result.reason];
  const { account } = useAccount();
  const ranked = useRunRank(result.levelId);
  const level = levelName({ id: result.levelId, name: result.level });
  if (result.test) {
    return (
      <div className="overlay overlay-dim">
        <div className="card card-result">
          <div className="result-main">
            <div className={`reason reason-${result.reason}`}>
              {reason.icon}
              <span>{t('Test drive: {reason}', { reason: reason.title.toLowerCase() })}</span>
            </div>
            <div className="result-distance">
              {num(result.distance)}
              <span className="unit">{t('m')}</span>
            </div>
            <div className="result-stars" title={t('The star goals of your level')}>
              {result.goals.map((g, i) => (
                <span key={g} className="result-star">
                  <StarIcon size={30} filled={i < result.stars} />
                  <small>{t('{n} m', { n: g })}</small>
                </span>
              ))}
            </div>
            <div className="sub">{t('The goals come from how hard the road is. Test drives keep no coins or records.')}</div>
          </div>
          <div className="result-side">
            <button className="btn btn-primary" onClick={onEditor} autoFocus>
              <MapIcon /> {t('Back to the editor')}
            </button>
            <button className="btn" onClick={onRetry}>
              <RestartIcon /> {t('Drive it again')}
            </button>
            <button className="btn btn-ghost" onClick={onTitle}>
              <HomeIcon /> {t('Menu')}
            </button>
          </div>
        </div>
      </div>
    );
  }
  const [g1, g2, g3] = result.goals;
  // (A challenge's run says how far it was from the challenge's distance in its outcome.)
  const ahead = result.challenge ? null : result.ahead;
  const dare = !result.challenge && !result.trial && canSetChallenge(result.levelId);
  const shared = canShare(result.levelId);
  return (
    <div className="overlay overlay-dim">
      <div className="card card-result">
        <div className="result-main">
          <div className={`reason reason-${result.reason}`}>
            {reason.icon}
            <span>{reason.title}</span>
          </div>

          <div className="result-distance">
            {num(result.distance)}
            <span className="unit">{t('m')}</span>
          </div>
          <div className="result-stars" title={t('Goals: {a} m, {b} m, {c} m', { a: g1, b: g2, c: g3 })}>
            {result.goals.map((g, i) => (
              <span key={g} className="result-star">
                <StarIcon size={30} filled={i < result.stars} />
                <small>{t('{n} m', { n: g })}</small>
              </span>
            ))}
          </div>
          {result.beatLeader && (
            <div className="ribbon ribbon-leader">
              <TrophyIcon size={18} /> {t("You beat {name}'s record of {n} m!", { name: result.beatLeader.username, n: result.beatLeader.distance })}
            </div>
          )}
          {result.newBest && !result.beatLeader ? (
            <div className="ribbon">{t('New best in {level}!', { level })}</div>
          ) : result.newBest || ahead?.kind === 'own' ? null : (
            <div className="sub">{t('Best in {level}: {n} m', { level, n: result.best })}</div>
          )}
          {ahead && <RecordLeft ahead={ahead} />}
          {ranked?.newBest && ranked.rank !== null && (
            <div className={`rank-line${ranked.rank === 1 ? ' rank-first' : ''}`}>
              <TrophyIcon size={20} /> {ranked.rank === 1 ? t('No. 1 on the {level} leaderboard!', { level }) : t('#{rank} on the {level} leaderboard', { rank: ranked.rank, level })}
            </div>
          )}
          {!account && (result.newBest || result.beatLeader) && result.distance > 0 && (
            <button className="btn btn-ghost btn-small rank-cta" onClick={onAccount}>
              <UserIcon size={16} /> {result.beatLeader ? t('Sign in to take the top spot on the leaderboard') : t('Sign in to put your runs on the leaderboard')}
            </button>
          )}
          {result.challenge && <ChallengeOutcome result={result} challenge={result.challenge} ranked={ranked} />}
          {account && isUserLevelId(result.levelId) && <RateLevel levelId={result.levelId} />}
          {result.welcome > 0 && <GetTheApp />}
        </div>

        <div className="result-side">
          <div className="tally">
            <div className="tally-row">
              <span>{t('Coins collected')}</span>
              <span className="tally-value">
                <CoinIcon size={18} /> {num(result.coins)}
              </span>
            </div>
            <div className="tally-row">
              <span>
                {t('Stunt bonus')}
                {result.flips > 0 && (
                  <em>
                    {SEP}
                    {t(result.flips === 1 ? '{n} flip' : '{n} flips', { n: result.flips })}
                  </em>
                )}
                {result.bestAir > 0 && (
                  <em>
                    {SEP}
                    {t('{s}s air', { s: result.bestAir })}
                  </em>
                )}
              </span>
              <span className="tally-value">
                <CoinIcon size={18} /> {num(result.bonus)}
              </span>
            </div>
            {result.spent > 0 && (
              <div className="tally-row tally-spent">
                <span>
                  {t('Paid to continue')}
                  {result.continues > 1 && (
                    <em>
                      {SEP}
                      {t('{n} times', { n: result.continues })}
                    </em>
                  )}
                </span>
                <span className="tally-value">
                  <CoinIcon size={18} /> {num(result.spent)}
                </span>
              </div>
            )}
            {result.welcome > 0 && (
              <div className="tally-row tally-welcome">
                <span>
                  <GiftIcon size={16} /> {t('Welcome bonus +50%')}
                </span>
                <span className="tally-value">
                  <CoinIcon size={18} /> {num(result.welcome)}
                </span>
              </div>
            )}
            <div className="tally-row tally-total">
              <span>{t('Total coins')}</span>
              <span className="tally-value">
                <CoinIcon size={18} /> {num(result.bank)}
              </span>
            </div>
          </div>
          <p className="sub teaser">{t('Spend your coins in the garage on upgrades and new cars.')}</p>

          {result.trial ? (
            <button className="btn btn-primary" onClick={onLevel} autoFocus>
              <PlayIcon /> {t('Keep driving {level}', { level })}
            </button>
          ) : result.challenge && result.distance > result.challenge.target ? (
            <button className="btn btn-primary" onClick={onChallenges} autoFocus>
              <SwordsIcon /> {t('Challenges')}
            </button>
          ) : (
            <button className="btn btn-primary" onClick={onRetry} autoFocus>
              <RestartIcon /> {t('Drive again')}
            </button>
          )}
          {result.distance > 0 && (dare || shared) && (
            <div className="result-send">
              {dare && (
                <button className="btn btn-challenge" onClick={onChallenge}>
                  <SwordsIcon /> {t('Challenge a player')}
                </button>
              )}
              {shared && (
                <ShareButton
                  className="share-run"
                  label={dare ? t('Share') : t('Share your run')}
                  text={() => runShareText(level, result.distance, result.stars)}
                  url={() => levelLink(result.levelId, result.distance)}
                />
              )}
            </div>
          )}
          <div className="btn-row btn-row-even">
            {result.challenge && result.distance <= result.challenge.target ? (
              <button className="btn" onClick={onChallenges}>
                <SwordsIcon /> {t('Challenges')}
              </button>
            ) : (
              <button className="btn" onClick={onGarage}>
                <GarageIcon /> {t('Garage')}
              </button>
            )}
            <button className="btn btn-ghost" onClick={onTitle}>
              <HomeIcon /> {t('Menu')}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * A run ended (out of fuel, wrecked or flipped over) and can go on for coins (game:offer): carry on driving from
 * there, or see how it went (the game over card).
 */
export function ContinueCard({ offer, onContinue, onGiveUp }: { offer: ContinueOffer; onContinue: () => void; onGiveUp: () => void }) {
  const reason = offer.bike && offer.reason === 'flip' ? { title: t('Rider down!'), icon: REASONS.flip.icon } : REASONS[offer.reason];
  return (
    <div className="overlay overlay-dim">
      <div className="card card-result card-continue">
        <div className="result-main">
          <div className={`reason reason-${offer.reason}`}>
            {reason.icon}
            <span>{reason.title}</span>
          </div>
          <div className="result-distance">
            {num(offer.distance)}
            <span className="unit">{t('m')}</span>
          </div>
          {offer.ahead && <RecordLeft ahead={offer.ahead} />}
          <p className="sub">{offer.bike ? t('Carry on from here with a full tank and your bike repaired.') : t('Carry on from here with a full tank and your car repaired.')}</p>
        </div>
        <div className="result-side">
          <button className="btn btn-buy btn-big" onClick={onContinue} autoFocus aria-label={t('Continue for {n} coins', { n: offer.price })}>
            <PlayIcon /> {t('Continue')}
            <span className="continue-price">
              <CoinIcon size={20} /> {num(offer.price)}
            </span>
          </button>
          <div className="continue-bank">{t('You have {n} coins', { n: offer.bank })}</div>
          <button className="btn btn-ghost" onClick={onGiveUp}>
            {t('No thanks')}
          </button>
          {/* The doubling stands out once the run has been carried on: it's why the price is higher. */}
          <p className="hint">
            {t('Continuing costs {n} coins more for every kilometre driven.', { n: CONTINUE_PER_KM })}{' '}
            <span className={offer.continues > 0 ? 'continue-doubled' : undefined}>{t('Every time you continue in the same run, the price doubles.')}</span>
          </p>
        </div>
      </div>
    </div>
  );
}

export function RotateHint() {
  return (
    <div className="rotate-hint">
      <div className="rotate-phone" />
      <p>{t('Turn your phone sideways to play')}</p>
    </div>
  );
}
