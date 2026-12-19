// A player's profile: who they are, their challenge wins and badges, how their levels have done, and their listed
// levels to open and drive. Opened from a name in the level lists, on a shared level, on a leaderboard or in the
// challenges; makers see their own from Mine.

import { useCallback, useEffect, useState } from 'react';
import { getLevel } from '../game/levels';
import { isFa, num, t } from '../i18n';
import { levelLink } from '../links';
import { api, ApiFailure } from '../net/api';
import { drivable } from '../net/levels';
import type { RaceCreatorProfile, RaceLevelInfo } from '../net/types';
import { selectLevel } from '../progress';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { BadgeShelf, TopBadge } from './Badges';
import { ChevronIcon, CoinIcon, PlayIcon, StarIcon, SwordsIcon } from './icons';
import { errorText, levelName, openPlayerLevel, PlayerLevelRow, type Notice } from './Levels';
import { levelShareText, ShareButton } from './Share';

/** The month and year an account was made, in the player's language (and calendar). */
const joined = (iso: string): string => new Date(iso).toLocaleDateString(isFa ? 'fa-IR' : 'en-US', { year: 'numeric', month: 'long' });

/** A round badge with the first letter of the name, in a colour of its own. */
export function Avatar({ name }: { name: string }) {
  let hash = 0;
  for (const ch of name) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span className="creator-avatar" style={{ background: `hsl(${hash % 360} 70% 52%)` }} aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function CreatorProfile({
  creatorId,
  onBack,
  onDrive,
  onAccount,
  onCoins,
  onChallenge,
}: {
  creatorId: number;
  onBack: () => void;
  /** Drives the selected level. */
  onDrive: () => void;
  onAccount: () => void;
  onCoins: () => void;
  /** Opens the form for a challenge to this player. */
  onChallenge: (opponent: { id: number; username: string }) => void;
}) {
  const { account } = useAccount();
  const [profile, setProfile] = useState<RaceCreatorProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [save, setSave] = useState(loadSave);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const mine = account?.user.id === creatorId;

  useEffect(() => {
    let live = true;
    setError(null);
    api.creator(creatorId).then(
      (p) => live && setProfile(p),
      (e: unknown) => {
        if (!live) return;
        if (e instanceof ApiFailure && e.status === 404) setMissing(true);
        else setError(errorText(e));
      },
    );
    return () => {
      live = false;
    };
  }, [creatorId, attempt]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  const pick = (id: string) => {
    const next = selectLevel(id);
    if (next) setSave(next);
  };

  const replace = useCallback((info: RaceLevelInfo) => setProfile((p) => p && { ...p, levels: p.levels.map((l) => (l.id === info.id ? info : l)) }), []);

  const open = async (info: RaceLevelInfo) => {
    setBusy(info.id);
    await openPlayerLevel(info, { signedIn: !!account, bank: save.bank, onAccount, onCoins, setNotice, replace });
    setBusy(null);
    setSave(loadSave());
  };

  const name = profile?.creator.username ?? '';
  const stats = profile?.stats;
  return (
    <div className="overlay overlay-garage">
      <div className="garage levels creator">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label={t('Back')}>
            <ChevronIcon dir="left" /> <span className="back-label">{t('Back')}</span>
          </button>
          <h2>{mine ? t('Your profile') : name}</h2>
          <button className="wallet wallet-btn" onClick={onCoins} aria-label={t('Coins: get more')}>
            <CoinIcon /> {num(save.bank)} <span className="wallet-plus">+</span>
          </button>
        </header>

        <div className="level-list">
          {missing && <div className="list-state">{t("This player's profile isn't available.")}</div>}
          {error && (
            <div className="list-state">
              <p>{error}</p>
              <button className="btn btn-small" onClick={() => setAttempt((n) => n + 1)}>
                {t('Try again')}
              </button>
            </div>
          )}
          {!profile && !missing && !error && <div className="list-state muted">{t('Loading the profile…')}</div>}
          {profile && stats && (
            <>
              <section className="creator-card">
                <Avatar name={name} />
                <div className="creator-who">
                  <strong className="creator-name">{name}</strong>
                  <span className="muted">{t('Joined {date}', { date: joined(profile.creator.since) })}</span>
                  {mine && <span className="creator-note">{t('This is how other players see your profile.')}</span>}
                </div>
                {!mine && (
                  <button className="btn btn-small creator-challenge" onClick={() => (account ? onChallenge(profile.creator) : onAccount())}>
                    <SwordsIcon size={18} /> {t('Challenge {name}', { name })}
                  </button>
                )}
                <div className="creator-stats">
                  <span className="creator-stat">
                    <strong>{num(stats.levels)}</strong> {t(stats.levels === 1 ? 'level' : 'levels')}
                  </span>
                  <span className="creator-stat">
                    <strong>{num(stats.plays)}</strong> {t(stats.plays === 1 ? 'play' : 'plays')}
                  </span>
                  <span className="creator-stat">
                    <strong>{num(stats.unlocks)}</strong> {t('opened')}
                  </span>
                  <span className="creator-stat">
                    <strong>
                      <TopBadge wins={profile.wins} size={15} /> {num(profile.wins)}
                    </strong>{' '}
                    {t(profile.wins === 1 ? 'challenge won' : 'challenges won')}
                  </span>
                  {stats.ratings > 0 && (
                    <span
                      className="creator-stat"
                      title={t(stats.ratings === 1 ? '{rating} stars from {n} player' : '{rating} stars from {n} players', { rating: num(stats.rating), n: stats.ratings })}
                    >
                      <strong>
                        <StarIcon filled size={15} /> {num(stats.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                      </strong>{' '}
                      {t(stats.ratings === 1 ? '{n} rating' : '{n} ratings', { n: stats.ratings })}
                    </span>
                  )}
                </div>
                {profile.wins > 0 && <BadgeShelf wins={profile.wins} />}
              </section>
              {profile.levels.length > 0 && <h3 className="level-heading">{t('Levels by {name}', { name })}</h3>}
              {profile.levels.map((info) => (
                <PlayerLevelRow
                  key={info.id}
                  info={info}
                  save={save}
                  onPick={pick}
                  byline={false}
                  action={
                    mine ? (
                      <ShareButton
                        className="btn-small"
                        iconOnly
                        label={t('Share “{name}”', { name: info.name })}
                        text={() => levelShareText(info.name)}
                        url={() => levelLink(info.id)}
                      />
                    ) : drivable(info) ? undefined : (
                      <button className="btn btn-buy btn-small" disabled={busy !== null} onClick={() => void open(info)} aria-label={t('Open for {n} coins', { n: info.price })}>
                        {busy === info.id ? (
                          '…'
                        ) : (
                          <>
                            <CoinIcon size={16} /> {num(info.price)}
                          </>
                        )}
                      </button>
                    )
                  }
                />
              ))}
              {profile.levels.length === 0 && (
                <div className="list-state">{mine ? t("You haven't listed any levels yet.") : t("{name} hasn't listed any levels yet.", { name })}</div>
              )}
            </>
          )}
        </div>

        {notice && (
          <div className="level-notice" role="status">
            <span>{notice.text}</span>
            {notice.action && (
              <button className="btn btn-small btn-primary" onClick={notice.action.run}>
                {notice.action.label}
              </button>
            )}
          </div>
        )}

        <footer className="garage-foot">
          <span className="foot-hint">{t('Levels made by players. Open one with coins: its maker gets half.')}</span>
          <button className="btn btn-primary btn-drive" onClick={onDrive}>
            <PlayIcon /> {t('Drive in {level}', { level: levelName(getLevel(save.level)) })}
          </button>
        </footer>
      </div>
    </div>
  );
}
