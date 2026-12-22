// Challenges between players (net/challenges.ts; rules in net/challengeRules.ts): the player's wins and badges,
// requests to answer, the ones the player is taking on, the ones they sent, and how the last week's ended; and the
// form that sends a new one.

import { useCallback, useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { getLevel } from '../game/levels';
import { isUserLevelId } from '../game/userLevels';
import { num, t } from '../i18n';
import { tx } from '../i18n/react';
import { api, ApiFailure, isOffline } from '../net/api';
import { CHALLENGE_HOURS, CHALLENGE_REQUEST_DAYS, COUNTED_WINS_PER_DAY, PLAYER_SEARCH_MIN, type ChallengeBadge } from '../net/challengeRules';
import { attentionCount, knownChallenges, knownWins, loadChallenges, markBadgeSeen, markChallengesSeen, onChallenges, putChallenge, unseenBadge } from '../net/challenges';
import { runReported } from '../net/runs';
import type { RaceChallenge, RaceChallengeLevel, RaceLevelInfo } from '../net/types';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { ChallengeRecord } from './Badges';
import { Avatar } from './Creator';
import { ChevronIcon, CoinIcon, PlayIcon, SwordsIcon, UserIcon } from './icons';
import { errorText, levelName } from './Levels';

/** Between the details on a line (a middle dot; Persian has its comma). */
const SEP = t(' · ');

/** Who to challenge, and on which level, when the form opens from the end of a run, a profile, the leaderboard or a rematch. */
export interface ChallengeDraft {
  opponent?: { id: number; username: string };
  levelId?: string;
}

/** The signed-in player's challenges and counted wins (null until loaded), and how many want their attention; follows changes. */
export function useChallenges(): { challenges: RaceChallenge[] | null; wins: number | null; attention: number } {
  const [, setTick] = useState(0);
  useEffect(() => onChallenges(() => setTick((n) => n + 1)), []);
  return { challenges: knownChallenges(), wins: knownWins(), attention: attentionCount() };
}

/** The time now, again every `everyMs`: for the time left on challenges. */
function useNow(everyMs: number): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), everyMs);
    return () => window.clearInterval(timer);
  }, [everyMs]);
  return now;
}

/** How long until `endsAt`: minutes in the last hour, hours for two days, then days and hours. */
export function timeLeft(endsAt: number, now: number): string {
  const ms = endsAt - now;
  if (ms <= 0) return t("Time's up");
  const minutes = Math.ceil(ms / 60000);
  if (minutes < 60) return t('{n} min left', { n: minutes });
  const hours = Math.floor(minutes / 60);
  return hours < 48 ? t('{n} h left', { n: hours }) : t('{d} d {h} h left', { d: Math.floor(hours / 24), h: hours % 24 });
}

/** A challenge's level by name: a player's level as listed, one of the game's own in the player's language. */
export const challengeLevelName = (c: { levelId: string; level: RaceLevelInfo | null }): string =>
  c.level ? c.level.name : isUserLevelId(c.levelId) ? t('A removed level') : levelName(getLevel(c.levelId));

/** Whether a challenge's level can still be driven (a player's level its maker removed can't). */
const drivableLevel = (c: RaceChallenge): boolean => c.level !== null || !isUserLevelId(c.levelId);

export function Challenges({
  draft,
  onBack,
  onAccount,
  onCoins,
  onDrive,
  onProfile,
}: {
  /** Opens the form for a new challenge, filled in. */
  draft: ChallengeDraft | null;
  onBack: () => void;
  onAccount: () => void;
  onCoins: () => void;
  /** Drives a challenge the player is taking on. */
  onDrive: (c: RaceChallenge) => void;
  onProfile: (userId: number) => void;
}) {
  const { account } = useAccount();
  const { challenges, wins } = useChallenges();
  /** A badge earned since the player was last told, announced while the screen is open. */
  const [fresh, setFresh] = useState<ChallengeBadge | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [form, setForm] = useState<ChallengeDraft | null>(draft);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const now = useNow(30_000);
  const me = account?.user.id ?? null;
  const bank = loadSave().bank;

  const reload = useCallback(() => {
    setFailed(null);
    loadChallenges().catch((e: unknown) => setFailed(errorText(e)));
  }, []);

  useEffect(() => {
    if (me !== null) reload();
  }, [me, reload]);

  // Looking at the list clears the badge on the title screen.
  useEffect(() => {
    if (challenges) markChallengesSeen();
  }, [challenges]);

  // A new badge (won since the player last looked, say when time ran out on a challenge they sent) is announced once.
  useEffect(() => {
    if (wins === null) return;
    const badge = unseenBadge(wins);
    if (!badge) return;
    setFresh(badge);
    markBadgeSeen(wins);
  }, [wins]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && (form ? setForm(null) : onBack());
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [form, onBack]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const answer = async (c: RaceChallenge, action: 'accept' | 'decline' | 'cancel') => {
    setBusy(c.id);
    try {
      putChallenge(await api.answerChallenge(c.id, action));
      if (action === 'accept') setNotice(t('Challenge on! You have {n} hours.', { n: CHALLENGE_HOURS }));
    } catch (e) {
      setNotice(errorText(e));
      loadChallenges().catch(() => undefined);
    } finally {
      setBusy(null);
    }
  };

  const rival = (c: RaceChallenge) => (c.challenger.id === me ? c.opponent : c.challenger);
  const name = (c: RaceChallenge) => (
    <button type="button" className="link-btn" onClick={() => onProfile(rival(c).id)}>
      {rival(c).username}
    </button>
  );
  const list = challenges ?? [];
  const open = (c: RaceChallenge) => c.status === 'pending' || c.status === 'active';
  const requests = list.filter((c) => c.status === 'pending' && c.opponent.id === me);
  const yourTurn = list.filter((c) => c.status === 'active' && c.opponent.id === me);
  const sent = list.filter((c) => open(c) && c.challenger.id === me);
  const ended = list.filter((c) => !open(c));

  const row = (c: RaceChallenge, title: ReactNode, details: ReactNode, action?: ReactNode, tone = '') => (
    <div key={c.id} className={`challenge-row${tone ? ` challenge-${tone}` : ''}`}>
      <Avatar name={rival(c).username} />
      <div className="challenge-body">
        <div className="challenge-title">{title}</div>
        <div className="challenge-details">{details}</div>
      </div>
      {action && <div className="challenge-actions">{action}</div>}
    </div>
  );

  const levelLine = (c: RaceChallenge) => challengeLevelName(c);
  const time = (c: RaceChallenge) => <span className="challenge-time">{timeLeft(Date.parse(c.endsAt), now)}</span>;

  const endedRow = (c: RaceChallenge) => {
    const mine = c.challenger.id === me;
    const won = c.winnerId === me;
    const n = c.target;
    let title: ReactNode;
    switch (c.status) {
      case 'finished':
        title = mine
          ? won
            ? tx("{name} didn't beat your {n} m", { name: name(c), n })
            : tx('{name} beat your {n} m', { name: name(c), n })
          : won
            ? tx("You beat {name}'s {n} m", { name: name(c), n })
            : tx("{name}'s {n} m stood", { name: name(c), n });
        break;
      case 'declined':
        title = mine ? tx('{name} said no', { name: name(c) }) : tx('You said no to {name}', { name: name(c) });
        break;
      case 'expired':
        title = mine ? tx("{name} didn't answer", { name: name(c) }) : tx("You didn't answer {name}", { name: name(c) });
        break;
      default:
        title = mine ? tx('You took back your challenge to {name}', { name: name(c) }) : tx('{name} took back their challenge', { name: name(c) });
    }
    // A win adds to the player's count, unless it was past the day's limit.
    const counted =
      c.status === 'finished' && won ? <span className={c.counted ? 'challenge-counted' : 'muted'}>{c.counted ? t('+1 win') : t('Not counted: daily limit')}</span> : null;
    return row(
      c,
      title,
      <>
        {levelLine(c)}
        {c.best !== null && c.status === 'finished' && (
          <>
            {SEP}
            {mine ? t('Their best: {n} m', { n: c.best }) : t('Your best: {n} m', { n: c.best })}
          </>
        )}
        {counted && (
          <>
            {SEP}
            {counted}
          </>
        )}
      </>,
      <button className="btn btn-ghost btn-small" onClick={() => setForm({ opponent: rival(c), levelId: c.levelId })}>
        {t('Rematch')}
      </button>,
      c.status === 'finished' ? (won ? 'won' : 'lost') : 'over',
    );
  };

  return (
    <div className="overlay overlay-garage">
      <div className="garage levels challenges">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label={t('Back')}>
            <ChevronIcon dir="left" /> <span className="back-label">{t('Back')}</span>
          </button>
          <h2>
            <SwordsIcon size={22} /> {t('Challenges')}
          </h2>
          <button className="wallet wallet-btn" onClick={onCoins} aria-label={t('Coins: get more')}>
            <CoinIcon /> {num(bank)} <span className="wallet-plus">+</span>
          </button>
        </header>

        <div className="level-list">
          {!account && (
            <div className="list-state">
              <p>{t('Sign in to challenge other players: beat their best, or dare them to beat yours.')}</p>
              <button className="btn btn-primary btn-small" onClick={onAccount}>
                <UserIcon size={18} /> {t('Sign in')}
              </button>
            </div>
          )}
          {account && form && (
            <ChallengeForm
              key={`${form.opponent?.id ?? ''}:${form.levelId ?? ''}`}
              draft={form}
              onClose={() => setForm(null)}
              onSent={(c) => {
                setForm(null);
                setNotice(t('Challenge sent to {name}', { name: c.opponent.username }));
              }}
            />
          )}
          {account && failed && !challenges && (
            <div className="list-state">
              <p>{failed}</p>
              <button className="btn btn-small" onClick={reload}>
                {t('Try again')}
              </button>
            </div>
          )}
          {account && !challenges && !failed && <div className="list-state muted">{t('Loading your challenges…')}</div>}
          {account && challenges && wins !== null && <ChallengeRecord wins={wins} fresh={fresh} />}
          {account && challenges && list.length === 0 && !form && <div className="list-state">{t("No challenges yet. Send one: pick a player and a level you've driven.")}</div>}

          {requests.length > 0 && <h3 className="level-heading">{t('Requests')}</h3>}
          {requests.map((c) =>
            row(
              c,
              tx('{name} challenges you', { name: name(c) }),
              <>
                {t('Beat {n} m in {level}', { n: c.target, level: levelLine(c) })}
                {SEP}
                {t('You get {n} hours once you accept.', { n: CHALLENGE_HOURS })}
                {SEP}
                {time(c)}
              </>,
              <>
                <button className="btn btn-primary btn-small" disabled={busy !== null} onClick={() => void answer(c, 'accept')}>
                  {busy === c.id ? '…' : t('Accept')}
                </button>
                <button className="btn btn-ghost btn-small" disabled={busy !== null} onClick={() => void answer(c, 'decline')}>
                  {t('Decline')}
                </button>
              </>,
              'new',
            ),
          )}

          {yourTurn.length > 0 && <h3 className="level-heading">{t('Your turn')}</h3>}
          {yourTurn.map((c) =>
            row(
              c,
              tx("Beat {name}'s {n} m", { name: name(c), n: c.target }),
              <>
                {levelLine(c)}
                {SEP}
                {c.best !== null ? t('Your best: {n} m', { n: c.best }) : t("You haven't tried yet")}
                {SEP}
                {time(c)}
              </>,
              drivableLevel(c) ? (
                <button className="btn btn-primary btn-small" disabled={Date.parse(c.endsAt) <= now} onClick={() => onDrive(c)}>
                  <PlayIcon /> {t('Drive')}
                </button>
              ) : (
                <span className="muted">{t("This level isn't available anymore.")}</span>
              ),
              'turn',
            ),
          )}

          {sent.length > 0 && <h3 className="level-heading">{t('Sent')}</h3>}
          {sent.map((c) =>
            c.status === 'pending'
              ? row(
                  c,
                  tx('Waiting for {name}', { name: name(c) }),
                  <>
                    {t('Your {n} m in {level}', { n: c.target, level: levelLine(c) })}
                    {SEP}
                    {time(c)}
                  </>,
                  <button className="btn btn-ghost btn-small" disabled={busy !== null} onClick={() => void answer(c, 'cancel')}>
                    {busy === c.id ? '…' : t('Take back')}
                  </button>,
                )
              : row(
                  c,
                  tx('{name} accepted', { name: name(c) }),
                  <>
                    {t('{name} has to beat your {n} m in {level}', { name: rival(c).username, n: c.target, level: levelLine(c) })}
                    {SEP}
                    {c.best !== null ? t('Their best: {n} m', { n: c.best }) : t("{name} hasn't tried yet", { name: rival(c).username })}
                    {SEP}
                    {time(c)}
                  </>,
                ),
          )}

          {ended.length > 0 && <h3 className="level-heading">{t('Results')}</h3>}
          {ended.map(endedRow)}
        </div>

        {notice && (
          <div className="level-notice" role="status">
            <span>{notice}</span>
          </div>
        )}

        {/* While a challenge is being written, its own buttons get the room (on a phone they'd be below the screen's edge). */}
        {!form && (
          <footer className="garage-foot">
            <span className="foot-hint">{t('Dare a player to beat your best on a level. Wins earn badges.')}</span>
            {account && (
              <button className="btn btn-primary btn-drive" onClick={() => setForm({})}>
                <SwordsIcon /> {t('New challenge')}
              </button>
            )}
          </footer>
        )}
      </div>
    </div>
  );
}

type Player = { id: number; username: string };

/** A name as typed, without the @ some put in front. */
const nameOf = (typed: string): string => typed.trim().replace(/^@/, '');
/** What usernames can't have: Persian letters typed with the other keyboard, spaces... */
const NOT_IN_USERNAMES = /[^A-Za-z0-9_]/;

/**
 * The form for a new challenge: who (players are suggested from the 4th letter of a name typed), and on which of the
 * levels the player has a best on (the distance to beat).
 */
function ChallengeForm({ draft, onClose, onSent }: { draft: ChallengeDraft; onClose: () => void; onSent: (c: RaceChallenge) => void }) {
  const { account } = useAccount();
  const [username, setUsername] = useState(draft.opponent?.username ?? '');
  /** The player picked from the suggestions (or the one the form opened with): sent by id while the box shows their name. */
  const [picked, setPicked] = useState<Player | null>(draft.opponent ?? null);
  /** The last suggestions, and the name they were found for. */
  const [found, setFound] = useState<{ q: string; players: Player[] } | null>(null);
  const [listOpen, setListOpen] = useState(false);
  /** The suggestion the arrow keys are on. */
  const [active, setActive] = useState(-1);
  const [levels, setLevels] = useState<RaceChallengeLevel[] | null>(null);
  /** The level the form opened for, and the one picked. */
  const wanted = draft.levelId ?? null;
  const [levelId, setLevelId] = useState<string | null>(wanted);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const box = useRef<HTMLInputElement>(null);

  const typed = nameOf(username);
  const lower = typed.toLowerCase();
  const chosen = picked && picked.username.toLowerCase() === lower ? picked : null;
  const searchable = !chosen && typed.length >= PLAYER_SEARCH_MIN && !NOT_IN_USERNAMES.test(typed);

  // Suggestions, a moment after the player stops typing.
  useEffect(() => {
    if (!searchable) return;
    let live = true;
    const timer = window.setTimeout(() => {
      api.findPlayers(typed).then(
        (res) => {
          if (!live) return;
          setFound({ q: typed, players: res.players });
          setActive(-1);
        },
        () => undefined, // no connection: the whole name can still be typed
      );
    }, 200);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [typed, searchable]);

  // While the answer for the latest letter is on its way, the last one, narrowed down, stands in for it.
  const shown = searchable && found && lower.includes(found.q.toLowerCase()) ? found.players.filter((p) => p.username.toLowerCase().includes(lower)) : null;
  const answered = found?.q.toLowerCase() === lower;
  const listShown = listOpen && shown !== null && (shown.length > 0 || answered);
  const hint = !typed
    ? null
    : NOT_IN_USERNAMES.test(typed)
      ? t('Usernames are English letters, digits and _.')
      : !chosen && typed.length < PLAYER_SEARCH_MIN
        ? t('Type {n} letters or more to see matching players.', { n: PLAYER_SEARCH_MIN })
        : null;

  const pick = (p: Player) => {
    setUsername(p.username);
    setPicked(p);
    setListOpen(false);
    setError(null);
    // The keyboard goes away: what's left is the level and the button.
    box.current?.blur();
  };

  const onKey = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (!listShown) return;
    const n = shown!.length;
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n > 0) {
      e.preventDefault();
      setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0 && active < n) {
      e.preventDefault();
      pick(shown![active]);
    } else if (e.key === 'Escape') {
      // Only the list closes, not the form.
      e.stopPropagation();
      setListOpen(false);
    }
  };

  useEffect(() => {
    let live = true;
    // Straight from the end of a run: its distance has to be on the server first.
    void runReported()
      .then(api.challengeLevels)
      .then(
        (res) => {
          if (!live) return;
          // The level the form opened for comes first, picked. When it can't be set (no counted run there), the player
          // picks another: not one they didn't ask for.
          setLevels([...res.levels.filter((l) => l.levelId === wanted), ...res.levels.filter((l) => l.levelId !== wanted)]);
          setLevelId(res.levels.some((l) => l.levelId === wanted) ? wanted : wanted ? null : (res.levels[0]?.levelId ?? null));
        },
        (e: unknown) => live && setError(errorText(e)),
      );
    return () => {
      live = false;
    };
  }, [wanted]);

  const send = async () => {
    if (!typed) return setError(t('Type the name of the player to challenge.'));
    if (!levelId) return;
    const body = chosen ? { opponentId: chosen.id, levelId } : { username: typed, levelId };
    setBusy(true);
    setError(null);
    setListOpen(false);
    try {
      let c: RaceChallenge;
      const started = Date.now();
      try {
        c = await api.sendChallenge(body);
      } catch (e) {
        // A phone's connection can drop on the way (switching networks, say): once more, at once. It can't be sent twice:
        // two players have one challenge going at a time, and the server says so if the first one did get there.
        if (!isOffline(e) || Date.now() - started > 5000) throw e;
        c = await api.sendChallenge(body).catch(async (again: unknown) => {
          if (!(again instanceof ApiFailure && again.code === 'challenge_open')) throw again;
          await loadChallenges();
          const mine = knownChallenges()?.find(
            (x) =>
              x.status === 'pending' &&
              x.challenger.id === account?.user.id &&
              x.levelId === levelId &&
              (chosen ? x.opponent.id === chosen.id : x.opponent.username.toLowerCase() === lower),
          );
          if (!mine) throw again;
          return mine;
        });
      }
      putChallenge(c);
      onSent(c);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      className="challenge-form"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <h3>{t('New challenge')}</h3>
      <div className="field">
        <label htmlFor="challenge-player">{t('Player')}</label>
        <input
          id="challenge-player"
          ref={box}
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setListOpen(true);
            setError(null);
          }}
          onFocus={() => setListOpen(true)}
          // Later, so a tap on a suggestion lands first.
          onBlur={() => window.setTimeout(() => setListOpen(false), 150)}
          onKeyDown={onKey}
          placeholder={t('Their username')}
          role="combobox"
          aria-expanded={listShown}
          aria-controls="challenge-players"
          aria-autocomplete="list"
          aria-activedescendant={listShown && active >= 0 && shown![active] ? `challenge-player-${shown![active].id}` : undefined}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={40}
          dir="ltr"
          autoFocus={!draft.opponent}
        />
        {listShown && (
          <ul id="challenge-players" className="player-suggestions" role="listbox" aria-label={t('Players')}>
            {shown!.map((p, i) => (
              <li
                key={p.id}
                id={`challenge-player-${p.id}`}
                role="option"
                aria-selected={i === active}
                className={i === active ? 'on' : undefined}
                // Keeps the box focused on a computer, so the list doesn't close under the click.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
              >
                <Avatar name={p.username} />
                <span dir="ltr">{p.username}</span>
              </li>
            ))}
            {shown!.length === 0 && <li className="player-none">{t('No player with that name')}</li>}
          </ul>
        )}
        {hint && <small className="field-hint">{hint}</small>}
      </div>
      <div className="field">
        <span>{t('Level and distance to beat')}</span>
        {levels === null && !error && <span className="muted">{t('Loading your levels…')}</span>}
        {levels && levels.length === 0 && <span className="challenge-empty">{t('Drive a level while signed in first: your best there is the distance to beat.')}</span>}
        {levels && levels.length > 0 && wanted && !levels.some((l) => l.levelId === wanted) && (
          <span className="challenge-empty">{t('The server has no run of yours on that level yet: drive it again while signed in, or pick another one.')}</span>
        )}
        {levels && levels.length > 0 && (
          <div className="challenge-levels" role="radiogroup" aria-label={t('Level and distance to beat')}>
            {levels.map((l) => (
              <button
                key={l.levelId}
                type="button"
                role="radio"
                aria-checked={l.levelId === levelId}
                className={`challenge-level${l.levelId === levelId ? ' on' : ''}`}
                onClick={() => setLevelId(l.levelId)}
              >
                <span>{challengeLevelName(l)}</span>
                <small>{t('{n} m', { n: l.best })}</small>
              </button>
            ))}
          </div>
        )}
      </div>
      <p className="sub">
        {t('Once they accept, they have {h} hours to beat your best. Wins earn badges: up to {k} count each day, one per rival.', {
          h: CHALLENGE_HOURS,
          k: COUNTED_WINS_PER_DAY,
        })}{' '}
        {t("A request that isn't answered in {d} days lapses.", { d: CHALLENGE_REQUEST_DAYS })}
      </p>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <div className="btn-row">
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          {t('Cancel')}
        </button>
        <button type="submit" className="btn btn-primary" disabled={busy || !levelId}>
          {busy ? (
            '…'
          ) : (
            <>
              <SwordsIcon /> {t('Send challenge')}
            </>
          )}
        </button>
      </div>
    </form>
  );
}
