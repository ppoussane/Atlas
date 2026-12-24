// Notifications (net/notifications.ts): the bell on the title screen with the unread count, the list it opens, and
// the new ones popping up over the menus. Each says what happened in a sentence, with a way to act on it: the
// challenges, driving the level whose record was broken (or its leaderboard), or sharing a level that was approved. The
// answer to a bug report shows in full in the list, under what the player had written.

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { findCar } from '../game/car/carData';
import { LEVELS } from '../game/levels';
import { isUserLevelId } from '../game/userLevels';
import { num, t } from '../i18n';
import { tx } from '../i18n/react';
import { levelLink } from '../links';
import { ApiFailure } from '../net/api';
import { drivable } from '../net/levels';
import { noteWords } from '../net/noteWords';
import { knownNotifications, loadNotifications, markNotificationsRead, onNotifications, takeFresh, unreadNotifications } from '../net/notifications';
import { pushState, turnPushOff, turnPushOn, type PushState } from '../net/push';
import type { RaceNotification, RaceReportAnswer } from '../net/types';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { challengeLevelName } from './Challenges';
import { BellIcon, BugIcon, ChevronIcon, MapIcon, PlayIcon, SwordsIcon, TrophyIcon, UserIcon } from './icons';
import { errorText } from './Levels';
import { levelShareText, ShareButton } from './Share';

/** Between the details on a line (a middle dot; Persian has its comma). */
const SEP = t(' · ');

/** The signed-in player's notifications (null until loaded) and how many are unread; follows changes. */
export function useNotifications(): { notes: RaceNotification[] | null; unread: number } {
  const [, setTick] = useState(0);
  useEffect(() => onNotifications(() => setTick((n) => n + 1)), []);
  return { notes: knownNotifications(), unread: unreadNotifications() };
}

/** How long ago, roughly: minutes for the first hour, hours for the first day, then days. */
export function timeAgo(iso: string, now: number): string {
  const minutes = Math.floor((now - Date.parse(iso)) / 60000);
  if (minutes < 1) return t('Just now');
  if (minutes < 60) return t('{n} min ago', { n: minutes });
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? t('{n} h ago', { n: hours }) : t('{n} d ago', { n: Math.floor(hours / 24) });
}

/** What a notification says (net/noteWords.ts), with the other player and the level in bold. */
export function noteText(n: RaceNotification): ReactNode {
  const name = <strong>{n.actor?.username ?? '?'}</strong>;
  const level = <strong>{n.levelId ? challengeLevelName({ levelId: n.levelId, level: n.level }) : ''}</strong>;
  const { text, vars } = noteWords(n);
  return tx(text, { ...vars, name, level });
}

/** good: won, approved; bad: lost (a challenge, a record); quiet: no answer, not approved. */
function tone(n: RaceNotification): 'good' | 'bad' | 'quiet' | 'plain' {
  switch (n.kind) {
    case 'challenge_held':
    case 'level_approved':
      return 'good';
    case 'challenge_beaten':
    case 'challenge_missed':
    case 'record_beaten':
      return 'bad';
    case 'challenge_declined':
    case 'challenge_expired':
    case 'level_refused':
      return 'quiet';
    default:
      return 'plain';
  }
}

function NoteIcon({ n }: { n: RaceNotification }) {
  const icon = n.kind.startsWith('challenge_') ? (
    <SwordsIcon size={18} />
  ) : n.kind.startsWith('level_') ? (
    <MapIcon size={18} />
  ) : n.kind === 'record_beaten' ? (
    <TrophyIcon size={18} />
  ) : n.kind === 'report_answered' ? (
    <BugIcon size={20} />
  ) : (
    <BellIcon size={18} />
  );
  return <span className={`note-icon note-${tone(n)}`}>{icon}</span>;
}

/** An answered bug report in the list: the whole answer, and what it's about. */
function AnsweredReport({ report }: { report: RaceReportAnswer }) {
  return (
    <>
      <p className="note-text">
        <strong>{t('Your bug report was answered')}</strong>
      </p>
      <p className="note-answer" dir="auto">
        {report.answer}
      </p>
      <p className="note-asked" dir="auto">
        {report.message}
      </p>
    </>
  );
}

/** The level and the vehicle a report was about, after the time. */
function reportAbout(n: RaceNotification): string {
  const car = n.report?.carId ? findCar(n.report.carId) : null;
  return [n.levelId ? challengeLevelName({ levelId: n.levelId, level: n.level }) : '', car ? t(car.body.name) : '']
    .filter(Boolean)
    .map((s) => SEP + s)
    .join('');
}

/** Top-left on the title screen, for signed-in players: the bell, with how many notifications are unread. */
export function NotificationsButton({ onClick }: { onClick: () => void }) {
  const { account } = useAccount();
  const { unread } = useNotifications();
  if (!account) return null;
  return (
    <button className="pill-btn notes-pill" onClick={onClick} aria-label={unread > 0 ? t('Notifications: {n} new', { n: unread }) : t('Notifications')} title={t('Notifications')}>
      <BellIcon size={20} />
      {unread > 0 && <i className="pill-badge">{num(unread)}</i>}
    </button>
  );
}

/** Whether a notification's level can be driven from here: one of the game's that's unlocked, or a player's level this player has. */
function canDrive(n: RaceNotification): boolean {
  if (!n.levelId) return false;
  return isUserLevelId(n.levelId) ? !!n.level && drivable(n.level) : loadSave().levels.includes(n.levelId);
}

/**
 * At the top of the list: alerts on this phone or computer (net/push.ts), with a switch where the browser can show
 * them, a word about the Home Screen on iPhones, and nothing where they can't be had (the store app, old browsers).
 */
function AlertsSwitch() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    pushState().then(
      (s) => live && setState(s),
      () => live && setState('unavailable'),
    );
    return () => {
      live = false;
    };
  }, []);

  if (state === null || state === 'unsupported' || state === 'unavailable') return null;
  const on = state === 'on';
  const flip = async () => {
    setBusy(true);
    setFailed(null);
    try {
      setState(on ? await turnPushOff() : await turnPushOn());
    } catch (e) {
      // The server said no (errorText has its words), or the browser's push service couldn't be reached.
      setFailed(e instanceof ApiFailure ? errorText(e) : t("This browser can't get alerts right now."));
      setState(await pushState().catch(() => 'off' as const));
    } finally {
      setBusy(false);
    }
  };
  const hint =
    state === 'install'
      ? t('On iPhone and iPad, add Jaddeh to the Home Screen first to get alerts.')
      : state === 'blocked'
        ? t("Alerts are blocked for this site. Allow them in the browser's settings.")
        : t('Challenges and records taken from you, even when the game is closed.');
  return (
    <div className="notes-alerts">
      <BellIcon size={20} />
      <div className="notes-alerts-text">
        <strong>{t('Alerts on this device')}</strong>
        <span>{failed ?? hint}</span>
      </div>
      {state !== 'install' && (
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label={t('Alerts on this device')}
          className={`switch${on ? ' on' : ''}`}
          disabled={busy || state === 'blocked'}
          onClick={() => void flip()}
        >
          <i />
        </button>
      )}
    </div>
  );
}

/** The list the bell opens, newest first. Opening it marks them read; those that were new stay marked while it's open. */
export function NotificationsScreen({
  onBack,
  onAccount,
  onChallenges,
  onDrive,
  onLeaderboard,
}: {
  onBack: () => void;
  onAccount: () => void;
  onChallenges: () => void;
  /** Drives the level a record was broken on. */
  onDrive: (n: RaceNotification) => void;
  /** The leaderboard of one of the game's levels. */
  onLeaderboard: (levelId: string) => void;
}) {
  const { account } = useAccount();
  const { notes } = useNotifications();
  const [failed, setFailed] = useState<string | null>(null);
  const [fresh, setFresh] = useState<ReadonlySet<number>>(new Set());
  const [now, setNow] = useState(Date.now);

  const me = account?.user.id ?? null;

  const reload = useCallback(() => {
    setFailed(null);
    loadNotifications().catch((e: unknown) => setFailed(errorText(e)));
  }, []);

  useEffect(() => {
    if (me !== null) reload();
  }, [me, reload]);

  // What's unread is seen now: it stays marked as new while the list is open.
  useEffect(() => {
    const unseen = notes?.filter((n) => !n.read).map((n) => n.id) ?? [];
    if (unseen.length === 0) return;
    setFresh((old) => new Set([...old, ...unseen]));
    markNotificationsRead();
  }, [notes]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onBack();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack]);

  return (
    <div className="overlay overlay-garage">
      <div className="garage notes">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack}>
            <ChevronIcon dir="left" /> {t('Back')}
          </button>
          <h2>
            <BellIcon /> {t('Notifications')}
          </h2>
          <span />
        </header>

        <div className="notes-body">
          {account && <AlertsSwitch />}
          {!account && (
            <div className="board-note">
              <p>{t('Sign in to hear when players challenge you or break your records.')}</p>
              <button className="btn btn-small btn-primary" onClick={onAccount}>
                <UserIcon size={18} /> {t('Sign in')}
              </button>
            </div>
          )}
          {account && !notes && !failed && <p className="board-note">{t('Loading…')}</p>}
          {account && !notes && failed && (
            <div className="board-note">
              <p>{failed}</p>
              <button className="btn btn-small" onClick={reload}>
                {t('Try again')}
              </button>
            </div>
          )}
          {account && notes?.length === 0 && <p className="board-note">{t("Nothing yet. You'll hear here when a player challenges you or breaks one of your records.")}</p>}
          {account && notes && notes.length > 0 && (
            <ul className="notes-list">
              {notes.map((n) => (
                <li key={n.id} className={`note ${fresh.has(n.id) ? 'note-new' : ''}${n.report ? ' note-tall' : ''}`}>
                  <NoteIcon n={n} />
                  <div className="note-body">
                    {n.report ? <AnsweredReport report={n.report} /> : <p className="note-text">{noteText(n)}</p>}
                    <span className="note-time">
                      {timeAgo(n.createdAt, now)}
                      {n.report && reportAbout(n)}
                      {n.kind === 'challenge_held' && !n.flag && (
                        <>
                          {SEP}
                          {t('Not counted: daily limit')}
                        </>
                      )}
                    </span>
                  </div>
                  <div className="note-actions">
                    {n.kind === 'record_beaten' ? (
                      <>
                        {n.levelId && LEVELS.some((l) => l.id === n.levelId) && (
                          <button className="icon-btn" onClick={() => onLeaderboard(n.levelId!)} aria-label={t('Leaderboard')} title={t('Leaderboard')}>
                            <TrophyIcon size={18} />
                          </button>
                        )}
                        {canDrive(n) && (
                          <button className="btn btn-small btn-primary" onClick={() => onDrive(n)}>
                            <PlayIcon size={18} /> {t('Drive')}
                          </button>
                        )}
                      </>
                    ) : n.kind === 'level_approved' && n.level?.status === 'published' ? (
                      <ShareButton className="btn-small" text={() => levelShareText(n.level!.name)} url={() => levelLink(n.level!.id)} />
                    ) : (
                      n.kind.startsWith('challenge_') && (
                        <button className="btn btn-small" onClick={onChallenges}>
                          <SwordsIcon size={16} /> {t('Challenges')}
                        </button>
                      )
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

/** How long new notifications stay up. */
const TOAST_MS = 8000;

/**
 * Pops new notifications up over the menus: the newest two, and a line for any more. While `hold` (driving, say)
 * they wait. A tap opens what one is about (`null`: the list).
 */
export function NotificationToasts({ hold, onOpen }: { hold: boolean; onOpen: (n: RaceNotification | null) => void }) {
  const [shown, setShown] = useState<{ notes: RaceNotification[]; more: number; key: number } | null>(null);

  useEffect(() => {
    if (hold) return;
    const check = () => {
      const fresh = takeFresh();
      if (fresh.length > 0) setShown({ notes: fresh.slice(-2).reverse(), more: Math.max(0, fresh.length - 2), key: Date.now() });
    };
    check();
    return onNotifications(check);
  }, [hold]);

  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);

  if (!shown || hold) return null;
  const open = (n: RaceNotification | null) => {
    setShown(null);
    onOpen(n);
  };
  return (
    <div key={shown.key} className="note-toasts" role="status">
      {shown.notes.map((n) => (
        <button key={n.id} className="note-toast" onClick={() => open(n)}>
          <NoteIcon n={n} />
          <span>{noteText(n)}</span>
        </button>
      ))}
      {shown.more > 0 && (
        <button className="note-toast note-more" onClick={() => open(null)}>
          <BellIcon size={18} />
          <span>{t(shown.more === 1 ? '{n} more notification' : '{n} more notifications', { n: shown.more })}</span>
        </button>
      )}
    </div>
  );
}
