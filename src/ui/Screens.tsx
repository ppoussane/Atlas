import { useEffect, useState, type ReactNode } from 'react';
import { bus, type RunRank, type RunResult } from '../bus';
import { GAME_TITLE } from '../config';
import { getCar } from '../game/car/carData';
import { getLevel } from '../game/levels';
import { isUserLevelId } from '../game/userLevels';
import { api, ApiFailure } from '../net/api';
import { myLevels, rememberLevel } from '../net/levels';
import { lastRunRank } from '../net/runs';
import type { SaveData } from '../storage';
import { SYNC_TEXT, useAccount } from './Account';
import {
  BikeIcon,
  CarIcon,
  CoinIcon,
  FlagIcon,
  FuelIcon,
  GarageIcon,
  HomeIcon,
  MapIcon,
  PlayIcon,
  RestartIcon,
  SoundIcon,
  StarIcon,
  TrophyIcon,
  UserIcon,
  WrenchIcon,
} from './icons';

/** Top-left on the title screen: who is signed in (and whether their progress is saved), or a way to sign in. */
function AccountButton({ onClick }: { onClick: () => void }) {
  const { account, sync } = useAccount();
  return (
    <button className={`pill-btn account-pill ${account ? `sync-${sync}` : ''}`} onClick={onClick} title={SYNC_TEXT[sync]}>
      <UserIcon size={18} />
      <span>{account ? account.user.username : 'Sign in'}</span>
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
  onAccount,
  onCoins,
  onMute,
}: {
  save: SaveData;
  muted: boolean;
  onStart: () => void;
  onGarage: () => void;
  onLevels: () => void;
  onLeaderboard: () => void;
  onAccount: () => void;
  onCoins: () => void;
  onMute: () => void;
}) {
  const [first, ...rest] = GAME_TITLE.split(' ');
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
          {level.name} · {level.place}
        </p>

        <div className="stat-row">
          <div className="stat">
            <span className="stat-label">
              <FlagIcon /> Best here
            </span>
            <span className="stat-value">{best.toLocaleString()} m</span>
          </div>
          <button className="stat stat-btn" onClick={onCoins} aria-label="Coins: get more">
            <span className="stat-label">
              <CoinIcon size={16} /> Coins
            </span>
            <span className="stat-value">
              {save.bank.toLocaleString()} <span className="stat-plus">+</span>
            </span>
          </button>
        </div>

        <div className="chip-row">
          <span className="car-chip">
            <MapIcon size={16} /> {level.name}
          </span>
          <span className="car-chip">
            {car.body.kind === 'bike' ? <BikeIcon /> : <CarIcon />} {car.body.name}
          </span>
        </div>

        <button className="btn btn-primary btn-big" onClick={onStart} autoFocus>
          <PlayIcon /> Start driving
        </button>
        <div className="btn-row btn-row-even">
          <button className="btn" onClick={onGarage}>
            <GarageIcon /> Garage
          </button>
          <button className="btn" onClick={onLevels}>
            <MapIcon /> Levels
          </button>
        </div>
        <p className="hint hint-desktop">
          <kbd>→</kbd> gas · <kbd>←</kbd> rear · keys also tilt the car in the air
        </p>
        <p className="hint hint-touch">Right pedal: gas · Left pedal: rear</p>
      </div>
      {/* Top left, clear of the title card: account, leaderboard, sound. */}
      <div className="title-corner">
        <AccountButton onClick={onAccount} />
        <button className="pill-btn" onClick={onLeaderboard} aria-label="Leaderboard">
          <TrophyIcon size={20} />
          <span className="pill-label">Leaderboard</span>
        </button>
        <button className="icon-btn" onClick={onMute} aria-label={muted ? 'Unmute' : 'Mute'}>
          <SoundIcon muted={muted} />
        </button>
      </div>
    </div>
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

export function PauseMenu({
  muted,
  onResume,
  onRestart,
  onTitle,
  onMute,
}: {
  muted: boolean;
  onResume: () => void;
  onRestart: () => void;
  onTitle: () => void;
  onMute: () => void;
}) {
  return (
    <div className="overlay overlay-dim">
      <div className="card">
        <h2>Paused</h2>
        <button className="btn btn-primary" onClick={onResume} autoFocus>
          <PlayIcon /> Resume
        </button>
        <button className="btn" onClick={onRestart}>
          <RestartIcon /> Restart
        </button>
        <button className="btn" onClick={onMute}>
          <SoundIcon muted={muted} /> Sound {muted ? 'off' : 'on'}
        </button>
        <button className="btn btn-ghost" onClick={onTitle}>
          <HomeIcon /> Main menu
        </button>
      </div>
    </div>
  );
}

const REASONS: Record<RunResult['reason'], { title: string; icon: ReactNode }> = {
  fuel: { title: 'Out of fuel', icon: <FuelIcon size={30} /> },
  wreck: { title: 'Wrecked!', icon: <WrenchIcon size={30} /> },
  flip: { title: 'Flipped over', icon: <RestartIcon size={30} /> },
};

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
      setMessage(e instanceof ApiFailure ? e.message : "Couldn't send your stars. Try again.");
    }
  };

  return (
    <div className="rate-level">
      <span>{state === 'done' ? 'Thanks for rating!' : `Rate “${known.name}”`}</span>
      <span className="rate-stars" role="radiogroup" aria-label="Your stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={stars === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} disabled={state === 'busy'} onClick={() => void rate(n)}>
            <StarIcon size={24} filled={stars !== null && n <= stars} />
          </button>
        ))}
      </span>
      {state === 'error' && <small className="form-error">{message}</small>}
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
}: {
  result: RunResult;
  onRetry: () => void;
  onGarage: () => void;
  onTitle: () => void;
  onAccount: () => void;
  /** After a test drive: back to the level editor. */
  onEditor: () => void;
}) {
  const reason =
    result.bike && result.reason === 'flip' ? { title: 'Rider down!', icon: REASONS.flip.icon } : REASONS[result.reason];
  const { account } = useAccount();
  const ranked = useRunRank(result.levelId);
  if (result.test) {
    return (
      <div className="overlay overlay-dim">
        <div className="card card-result">
          <div className="result-main">
            <div className={`reason reason-${result.reason}`}>
              {reason.icon}
              <span>Test drive: {reason.title.toLowerCase()}</span>
            </div>
            <div className="result-distance">
              {result.distance.toLocaleString()}
              <span className="unit">m</span>
            </div>
            <div className="result-stars" title="The star goals of your level">
              {result.goals.map((g, i) => (
                <span key={g} className="result-star">
                  <StarIcon size={30} filled={i < result.stars} />
                  <small>{g.toLocaleString()} m</small>
                </span>
              ))}
            </div>
            <div className="sub">The goals come from how hard the road is. Test drives keep no coins or records.</div>
          </div>
          <div className="result-side">
            <button className="btn btn-primary" onClick={onEditor} autoFocus>
              <MapIcon /> Back to the editor
            </button>
            <button className="btn" onClick={onRetry}>
              <RestartIcon /> Drive it again
            </button>
            <button className="btn btn-ghost" onClick={onTitle}>
              <HomeIcon /> Menu
            </button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className="overlay overlay-dim">
      <div className="card card-result">
        <div className="result-main">
          <div className={`reason reason-${result.reason}`}>
            {reason.icon}
            <span>{reason.title}</span>
          </div>

          <div className="result-distance">
            {result.distance.toLocaleString()}
            <span className="unit">m</span>
          </div>
          <div className="result-stars" title={`Goals: ${result.goals.map((g) => `${g} m`).join(', ')}`}>
            {result.goals.map((g, i) => (
              <span key={g} className="result-star">
                <StarIcon size={30} filled={i < result.stars} />
                <small>{g.toLocaleString()} m</small>
              </span>
            ))}
          </div>
          {result.beatLeader && (
            <div className="ribbon ribbon-leader">
              <TrophyIcon size={18} /> You beat {result.beatLeader.username}'s record of {result.beatLeader.distance.toLocaleString()} m!
            </div>
          )}
          {result.newBest && !result.beatLeader ? (
            <div className="ribbon">New best in {result.level}!</div>
          ) : result.newBest ? null : (
            <div className="sub">
              Best in {result.level}: {result.best.toLocaleString()} m
            </div>
          )}
          {ranked?.newBest && ranked.rank !== null && (
            <div className={`rank-line${ranked.rank === 1 ? ' rank-first' : ''}`}>
              <TrophyIcon size={20} /> {ranked.rank === 1 ? `No. 1 on the ${result.level} leaderboard!` : `#${ranked.rank.toLocaleString()} on the ${result.level} leaderboard`}
            </div>
          )}
          {!account && (result.newBest || result.beatLeader) && result.distance > 0 && (
            <button className="btn btn-ghost btn-small rank-cta" onClick={onAccount}>
              <UserIcon size={16} /> {result.beatLeader ? 'Sign in to take the top spot on the leaderboard' : 'Sign in to put your runs on the leaderboard'}
            </button>
          )}
          {account && isUserLevelId(result.levelId) && <RateLevel levelId={result.levelId} />}
        </div>

        <div className="result-side">
          <div className="tally">
            <div className="tally-row">
              <span>Coins collected</span>
              <span className="tally-value">
                <CoinIcon size={18} /> {result.coins.toLocaleString()}
              </span>
            </div>
            <div className="tally-row">
              <span>
                Stunt bonus
                {result.flips > 0 && <em> · {result.flips} flip{result.flips > 1 ? 's' : ''}</em>}
                {result.bestAir > 0 && <em> · {result.bestAir}s air</em>}
              </span>
              <span className="tally-value">
                <CoinIcon size={18} /> {result.bonus.toLocaleString()}
              </span>
            </div>
            <div className="tally-row tally-total">
              <span>Total coins</span>
              <span className="tally-value">
                <CoinIcon size={18} /> {result.bank.toLocaleString()}
              </span>
            </div>
          </div>
          <p className="sub teaser">Spend your coins in the garage on upgrades and new cars.</p>

          <button className="btn btn-primary" onClick={onRetry} autoFocus>
            <RestartIcon /> Drive again
          </button>
          <div className="btn-row btn-row-even">
            <button className="btn" onClick={onGarage}>
              <GarageIcon /> Garage
            </button>
            <button className="btn btn-ghost" onClick={onTitle}>
              <HomeIcon /> Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function RotateHint() {
  return (
    <div className="rotate-hint">
      <div className="rotate-phone" />
      <p>Turn your phone sideways to play</p>
    </div>
  );
}
