import { useCallback, useEffect, useState } from 'react';
import { getCar } from '../game/car/carData';
import { LEVELS, getLevel } from '../game/levels';
import { num, t } from '../i18n';
import { tx } from '../i18n/react';
import { api, isOffline } from '../net/api';
import type { RaceBoard, RaceBoardRow } from '../net/types';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { TopBadge } from './Badges';
import { ChevronIcon, SwordsIcon, TrophyIcon, UserIcon } from './icons';
import { levelName } from './Levels';

type Load = { status: 'loading' } | { status: 'ready'; board: RaceBoard } | { status: 'failed'; offline: boolean };

/** `onChallenge`: another player's row, for a signed-in player (whose own row keeps the button's place, so the distances line up). */
function Row({ row, mine, onProfile, onChallenge }: { row: RaceBoardRow; mine: boolean; onProfile: () => void; onChallenge?: () => void }) {
  return (
    <li className={`board-row ${mine ? 'mine' : ''}`}>
      <span className={`board-rank ${row.rank <= 3 ? `medal medal-${row.rank}` : ''}`}>{num(row.rank)}</span>
      <span className="board-name">
        <button type="button" className="link-btn" onClick={onProfile}>
          {row.username}
        </button>
        {/* Their best badge for challenges won. */}
        <TopBadge wins={row.wins} />
        {mine && <em> {t('(you)')}</em>}
      </span>
      <span className="board-car">{t(getCar(row.carId).body.name)}</span>
      <span className="board-distance">
        {t('{n} m', { n: row.distance })}
        {onChallenge && (
          <button
            type="button"
            className="icon-btn board-challenge"
            onClick={onChallenge}
            aria-label={t('Challenge {name}', { name: row.username })}
            title={t('Challenge {name}', { name: row.username })}
          >
            <SwordsIcon size={16} />
          </button>
        )}
        {!onChallenge && mine && <span className="board-challenge-space" aria-hidden="true" />}
      </span>
    </li>
  );
}

export function Leaderboard({
  level: startLevel = null,
  onBack,
  onAccount,
  onProfile,
  onChallenge,
}: {
  /** The level to show first (null: the one being played). */
  level?: string | null;
  onBack: () => void;
  onAccount: () => void;
  onProfile: (userId: number) => void;
  /** Opens the form for a challenge to this player, on this level. */
  onChallenge: (opponent: { id: number; username: string }, levelId: string) => void;
}) {
  const { account } = useAccount();
  const [levelId, setLevelId] = useState(() => (startLevel && LEVELS.some((l) => l.id === startLevel) ? startLevel : loadSave().level));
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const level = getLevel(levelId);

  const fetchBoard = useCallback(() => {
    let live = true;
    setLoad({ status: 'loading' });
    api.leaderboard(levelId).then(
      (board) => live && setLoad({ status: 'ready', board }),
      (e) => live && setLoad({ status: 'failed', offline: isOffline(e) }),
    );
    return () => {
      live = false;
    };
  }, [levelId]);

  // Refetch when the level changes or someone signs in (to show their own row).
  useEffect(fetchBoard, [fetchBoard, account?.user.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  const board = load.status === 'ready' ? load.board : null;
  const me = board?.me ?? null;
  const meListed = !!me && !!board?.rows.some((r) => r.userId === me.userId);

  return (
    <div className="overlay overlay-garage">
      <div className="garage leaderboard">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
          <h2>
            <TrophyIcon /> {t('Leaderboard')}
          </h2>
          <span />
        </header>

        <div className="board-levels" role="tablist" aria-label={t('Level')}>
          {LEVELS.map((l) => (
            <button key={l.id} role="tab" aria-selected={l.id === levelId} className={`btn btn-small ${l.id === levelId ? 'on' : ''}`} onClick={() => setLevelId(l.id)}>
              {levelName(l)}
            </button>
          ))}
        </div>

        <div className="board-body">
          <p className="board-caption">
            {tx('Furthest distance in {level} · {place}. Runs driven while signed in count.', { level: <strong>{levelName(level)}</strong>, place: t(level.place) })}
          </p>
          {load.status === 'loading' && <p className="board-note">{t('Loading…')}</p>}
          {load.status === 'failed' && (
            <div className="board-note">
              <p>{load.offline ? t('Leaderboards need a connection to the game server.') : t("Couldn't load the leaderboard.")}</p>
              <button className="btn btn-small" onClick={fetchBoard}>
                {t('Try again')}
              </button>
            </div>
          )}
          {board && board.rows.length === 0 && <p className="board-note">{t('No runs here yet. Be the first on the board!')}</p>}
          {board && board.rows.length > 0 && (
            <ol className="board-list">
              {board.rows.map((r) => (
                <Row
                  key={r.userId}
                  row={r}
                  mine={r.userId === me?.userId}
                  onProfile={() => onProfile(r.userId)}
                  onChallenge={account && r.userId !== account.user.id ? () => onChallenge({ id: r.userId, username: r.username }, levelId) : undefined}
                />
              ))}
              {me && !meListed && (
                <>
                  <li className="board-gap" aria-hidden="true">
                    ⋯
                  </li>
                  <Row row={me} mine onProfile={() => onProfile(me.userId)} />
                </>
              )}
            </ol>
          )}
        </div>

        <footer className="board-foot">
          {account ? (
            !me && board && <p className="hint">{t('Finish a run in {level} to get on this board.', { level: levelName(level) })}</p>
          ) : (
            <>
              <p className="hint">{t('Sign in to put your best runs on the leaderboards.')}</p>
              <button className="btn btn-small btn-primary" onClick={onAccount}>
                <UserIcon size={18} /> {t('Sign in')}
              </button>
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
