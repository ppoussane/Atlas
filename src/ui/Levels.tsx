import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { GAME_TITLE } from '../config';
import { sound } from '../game/audio/sound';
import { LEVELS, getLevel, starsFor, type LevelDef } from '../game/levels';
import type { UserLevelSettings } from '../game/userLevels';
import { isUserLevelId } from '../game/userLevels';
import { isFa, num, t } from '../i18n';
import { levelLink } from '../links';
import { api, ApiFailure } from '../net/api';
import { buyLevel, drivable, levelDef, levelsStopped, myLevels, onMyLevels, refreshMyLevels, rememberLevel } from '../net/levels';
import type { RaceLevelInfo, RaceLevelSort } from '../net/types';
import { selectLevel, unlockLevel } from '../progress';
import { loadSave, type SaveData } from '../storage';
import { useAccount } from './Account';
import { CheckIcon, ChevronIcon, CoinIcon, GiftIcon, LockIcon, MapIcon, PlayIcon, StarIcon, UserIcon } from './icons';
import { levelShareText, ShareButton } from './Share';
import { LevelEditor } from './LevelEditor';
import { LevelPreview } from './LevelPreview';
import { ReportLevel } from './ReportLevel';

export type LevelsTab = 'atlas' | 'players' | 'mine';

const PAGE = 30;

export interface Notice {
  text: string;
  /** A button next to the message. */
  action?: { label: string; run: () => void };
}

export const errorText = (e: unknown): string => (e instanceof ApiFailure ? e.message : e instanceof Error ? e.message : t('Something went wrong. Try again.'));

/** "1 play", "12 plays". */
const plays = (n: number): string => t(n === 1 ? '{n} play' : '{n} plays', { n });

/** Between the details on a line (a middle dot; Persian has its comma). */
const SEP = t(' · ');

/** A level's name on screen: the game's own levels in the player's language, players' levels as their makers named them. */
export const levelName = (level: { id: string; name: string }): string => (isUserLevelId(level.id) ? level.name : t(level.name));

/** Said about a level its maker published: an admin checks it before other players see it. */
const sentForApproval = (info: RaceLevelInfo): string =>
  t("“{name}” was sent for approval. You'll hear in your notifications when other players can find it.", { name: info.name });

/** The tab last open, so coming back (from the coin store, say) shows it again. */
let lastTab: LevelsTab | null = null;

export function Levels({
  onBack,
  onDrive,
  onTestDrive,
  onAccount,
  onCoins,
  onCreator,
  startTab,
  startInEditor = false,
}: {
  onBack: () => void;
  onDrive: () => void;
  /** Opens a level maker's profile. */
  onCreator: (creatorId: number) => void;
  /** Drives a level from the editor without saving anything. */
  onTestDrive: (def: LevelDef) => void;
  /** Opens the account screen; `fromEditor`: come back to the editor afterwards. */
  onAccount: (fromEditor?: boolean) => void;
  onCoins: () => void;
  startTab?: LevelsTab;
  startInEditor?: boolean;
}) {
  const [save, setSave] = useState(loadSave);
  // Open on the list with the level being played.
  const [tab, setTabState] = useState<LevelsTab>(() => startTab ?? lastTab ?? (isUserLevelId(loadSave().level) ? 'mine' : 'atlas'));
  const setTab = (next: LevelsTab) => {
    lastTab = next;
    setTabState(next);
  };
  const [editing, setEditing] = useState(startInEditor);
  const [walletKey, setWalletKey] = useState(0);
  const [notice, setNotice] = useState<Notice | null>(null);
  const { account } = useAccount();
  const current = getLevel(save.level);

  const bump = useCallback(() => {
    setSave(loadSave());
    setWalletKey((k) => k + 1);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || editing) return; // the editor handles its own
      onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onBack, editing]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(t);
  }, [notice]);

  const pick = (id: string) => {
    const next = selectLevel(id);
    if (next) setSave(next);
  };

  if (editing) {
    return (
      <LevelEditor
        onClose={() => setEditing(false)}
        onTestDrive={onTestDrive}
        onAccount={() => onAccount(true)}
        onPublished={(info) => {
          setEditing(false);
          setTab('mine');
          selectLevel(info.id);
          setSave(loadSave());
          setNotice({ text: sentForApproval(info) });
        }}
      />
    );
  }

  return (
    <div className="overlay overlay-garage">
      <div className="garage levels">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label={t('Back')}>
            <ChevronIcon dir="left" /> <span className="back-label">{t('Back')}</span>
          </button>
          <div className="level-tabs" role="tablist">
            {(
              [
                // The game's own levels, named after the game.
                ['atlas', t(GAME_TITLE)],
                ['players', t("Players'")],
                ['mine', t('Mine')],
              ] as const
            ).map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tab === id} className={`level-tab${tab === id ? ' on' : ''}`} onClick={() => setTab(id)}>
                {id === 'atlas' ? <MapIcon size={18} /> : id === 'players' ? <StarIcon filled size={18} /> : <UserIcon size={18} />}
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button key={walletKey} className="wallet wallet-btn" onClick={onCoins} aria-label={t('Coins: get more')}>
            <CoinIcon /> {num(save.bank)} <span className="wallet-plus">+</span>
          </button>
        </header>

        {tab === 'atlas' && <AtlasList save={save} onPick={pick} onChange={bump} />}
        {tab === 'players' && (
          <PlayerList save={save} signedIn={!!account} onPick={pick} onBought={bump} onAccount={() => onAccount()} onCoins={onCoins} onCreator={onCreator} setNotice={setNotice} />
        )}
        {tab === 'mine' && (
          <MyList
            save={save}
            signedIn={!!account}
            onPick={pick}
            onNew={() => setEditing(true)}
            onAccount={() => onAccount()}
            onProfile={() => account && onCreator(account.user.id)}
            onCreator={onCreator}
            setNotice={setNotice}
          />
        )}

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
          <span className="foot-hint">
            {tab === 'atlas'
              ? t("Earn stars by reaching each level's goal distances.")
              : tab === 'players'
                ? t('Levels made by players. Open one with coins: its maker gets half.')
                : t('Make your own levels, and earn coins when other players open them.')}
          </span>
          <button className="btn btn-primary btn-drive" onClick={onDrive}>
            <PlayIcon /> {t('Drive in {level}', { level: levelName(current) })}
          </button>
        </footer>
      </div>
    </div>
  );
}

/** Starts a list with the selected level in view. */
function useScrollToSelected(dep: unknown) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    const row = el?.querySelector<HTMLElement>('.level-row.selected');
    if (el && row) el.scrollTop = row.offsetTop - el.offsetTop - el.clientHeight / 2 + row.clientHeight / 2;
  }, [dep]);
  return box;
}

function Stars({ filled, of = 3, size = 16 }: { filled: number; of?: number; size?: number }) {
  return (
    <span className="stars">
      {Array.from({ length: of }, (_, i) => (
        <StarIcon key={i} filled={i < filled} size={size} />
      ))}
    </span>
  );
}

/** A level as one row of a list: its picture, name and details, and what can be done with it. */
function LevelRow({
  def,
  settings,
  selected,
  locked,
  onPick,
  details,
  action,
  tags,
}: {
  def: LevelDef;
  /** A player's level: its picture follows the real road. */
  settings?: UserLevelSettings;
  selected: boolean;
  locked: boolean;
  onPick: () => void;
  details: ReactNode;
  action?: ReactNode;
  tags?: ReactNode;
}) {
  return (
    <div
      className={`level-row${selected ? ' selected' : ''}${locked ? ' locked' : ''}`}
      onClick={() => !locked && onPick()}
      role="button"
      tabIndex={locked ? -1 : 0}
      onKeyDown={(e) => {
        // (Not a key pressed on one of the buttons inside.)
        if (!locked && e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onPick();
        }
      }}
      aria-label={[levelName(def), t(def.place), ...(locked ? [t('locked')] : []), ...(selected ? [t('selected')] : [])].join(isFa ? '، ' : ', ')}
    >
      <div className="level-row-thumb">
        <LevelPreview theme={def.theme} settings={settings} />
        {locked && (
          <span className="thumb-lock">
            <LockIcon size={20} />
          </span>
        )}
        {selected && (
          <span className="stage-tag tag-mine">
            <CheckIcon /> {t('Selected')}
          </span>
        )}
        {!selected && tags}
      </div>
      <div className="level-row-body">
        <div className="level-name">{levelName(def)}</div>
        {details}
      </div>
      {action && (
        <div className="level-row-action" onClick={(e) => e.stopPropagation()}>
          {action}
        </div>
      )}
    </div>
  );
}

function AtlasList({ save, onPick, onChange }: { save: SaveData; onPick: (id: string) => void; onChange: () => void }) {
  const box = useScrollToSelected(null);
  const freePick = save.freeLevel === null && LEVELS.some((l) => !save.levels.includes(l.id));

  const unlock = (id: string, free: boolean) => {
    if (!unlockLevel(id, free)) return sound.play('denied');
    onChange();
    sound.play('buy');
  };

  return (
    <div className="level-list" ref={box}>
      {freePick && (
        <p className="free-banner">
          <GiftIcon size={20} /> {t('Pick one level to unlock for free')}
        </p>
      )}
      {LEVELS.map((level) => {
        const unlocked = save.levels.includes(level.id);
        const best = save.levelBest[level.id] ?? 0;
        return (
          <LevelRow
            key={level.id}
            def={level}
            selected={save.level === level.id}
            locked={!unlocked}
            onPick={() => onPick(level.id)}
            tags={
              save.freeLevel === level.id ? (
                <span className="stage-tag tag-free">
                  <GiftIcon size={14} /> {t('Free pick')}
                </span>
              ) : undefined
            }
            details={
              <>
                <div className="level-place">
                  {t(level.place)}
                  {SEP}
                  <span className="level-feature">{t(level.feature)}</span>
                </div>
                {unlocked && (
                  <div className="level-progress">
                    <Stars filled={starsFor(level, best)} />
                    <span className="muted">{best > 0 ? t('Best {n} m', { n: best }) : t('Not driven yet')}</span>
                  </div>
                )}
              </>
            }
            action={
              unlocked ? undefined : (
                <div className="level-buy">
                  {freePick && (
                    <button className="btn btn-free btn-small" onClick={() => unlock(level.id, true)}>
                      <GiftIcon size={16} /> {t('Free')}
                    </button>
                  )}
                  <button className="btn btn-buy btn-small" disabled={save.bank < level.price} onClick={() => unlock(level.id, false)}>
                    <CoinIcon size={16} /> {num(level.price)}
                  </button>
                </div>
              )
            }
          />
        );
      })}
    </div>
  );
}

/** Average stars out of five, and how many players rated. */
function Rating({ info }: { info: RaceLevelInfo }) {
  if (info.ratings === 0) return <span className="level-rating level-rating-new">{t('New')}</span>;
  const rating = num(info.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  return (
    <span className="level-rating" title={t(info.ratings === 1 ? '{rating} stars from {n} player' : '{rating} stars from {n} players', { rating, n: info.ratings })}>
      <StarIcon filled size={14} /> {rating} <span className="muted">({num(info.ratings)})</span>
    </span>
  );
}

/** One player's level in a list. `onCreator`: its maker's name opens their profile; `byline: false` leaves the name out (their own profile). */
export function PlayerLevelRow({
  info,
  save,
  onPick,
  onCreator,
  byline = true,
  action,
  extra,
}: {
  info: RaceLevelInfo;
  save: SaveData;
  onPick: (id: string) => void;
  onCreator?: (creatorId: number) => void;
  byline?: boolean;
  action?: ReactNode;
  extra?: ReactNode;
}) {
  const def = levelDef(info);
  const open = drivable(info);
  const best = save.levelBest[info.id] ?? 0;
  return (
    <LevelRow
      def={def}
      settings={info.settings}
      selected={save.level === info.id}
      locked={!open}
      onPick={() => onPick(info.id)}
      tags={info.mine ? <span className="stage-tag tag-maker">{t('Yours')}</span> : undefined}
      details={
        <>
          <div className="level-place">
            {t(def.place)}
            {!info.mine && byline && (
              <>
                {SEP}
                {onCreator ? (
                  <button
                    type="button"
                    className="link-btn"
                    onClick={(e) => {
                      e.stopPropagation(); // not picking the level
                      onCreator(info.creator.id);
                    }}
                  >
                    {t('by {name}', { name: info.creator.username })}
                  </button>
                ) : (
                  t('by {name}', { name: info.creator.username })
                )}
              </>
            )}
            {SEP}
            <span className="level-feature">{t(def.feature)}</span>
          </div>
          <div className="level-progress">
            <Rating info={info} />
            {open ? (
              <span className="muted level-best">
                <Stars filled={starsFor(def, best)} size={13} /> {best > 0 ? t('Best {n} m', { n: best }) : t('Not driven yet')}
              </span>
            ) : (
              <span className="muted">{plays(info.plays)}</span>
            )}
            <ReportLevel info={info} />
          </div>
          {extra}
        </>
      }
      action={action}
    />
  );
}

/** A list of players' levels from the server, loaded a page at a time as it scrolls. */
function usePlayerLevels(sort: RaceLevelSort) {
  const [levels, setLevels] = useState<RaceLevelInfo[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const token = useRef(0);
  const loadingRef = useRef(false);

  const load = useCallback(
    async (from: number) => {
      const mine = ++token.current;
      loadingRef.current = true;
      setLoading(true);
      setError(null);
      try {
        const page = await api.levels(sort, from, PAGE);
        if (mine !== token.current) return;
        setLevels((old) => {
          const kept = from === 0 ? [] : old;
          const seen = new Set(kept.map((l) => l.id));
          return [...kept, ...page.levels.filter((l) => !seen.has(l.id))];
        });
        setTotal(page.total);
      } catch (e) {
        if (mine === token.current) setError(errorText(e));
      } finally {
        if (mine === token.current) {
          loadingRef.current = false;
          setLoading(false);
        }
      }
    },
    [sort],
  );

  useEffect(() => {
    setLevels([]);
    setTotal(0);
    void load(0);
  }, [load]);

  const replace = (info: RaceLevelInfo) => setLevels((old) => old.map((l) => (l.id === info.id ? info : l)));
  const more = () => {
    if (!loadingRef.current && !error && levels.length < total) void load(levels.length);
  };
  return { levels, total, loading, error, retry: () => void load(levels.length), more, replace };
}

/** Calls `onVisible` when the element scrolls into view (to load the next page). */
function useSentinel(onVisible: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const cb = useRef(onVisible);
  cb.current = onVisible;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) cb.current();
    }, { rootMargin: '240px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

/**
 * Opens (buys) a player's level for the signed-in player, saying what's missing first (an account, coins) and what
 * went wrong after. `replace` gets the level's new details (bought, or a price its maker changed meanwhile).
 */
export async function openPlayerLevel(
  info: RaceLevelInfo,
  ctx: { signedIn: boolean; bank: number; onAccount: () => void; onCoins: () => void; setNotice: (n: Notice) => void; replace: (info: RaceLevelInfo) => void },
): Promise<RaceLevelInfo | null> {
  if (!ctx.signedIn) {
    ctx.setNotice({ text: t("Sign in to open players' levels: they stay in your account."), action: { label: t('Sign in'), run: ctx.onAccount } });
    return null;
  }
  if (ctx.bank < info.price) {
    sound.play('denied');
    ctx.setNotice({ text: t('You need {n} more coins to open “{name}”.', { n: info.price - ctx.bank, name: info.name }), action: { label: t('Get coins'), run: ctx.onCoins } });
    return null;
  }
  try {
    const level = await buyLevel(info);
    ctx.replace(level);
    selectLevel(level.id);
    sound.play('buy');
    return level;
  } catch (e) {
    sound.play('denied');
    // The creator changed the price since the list loaded: show the new one, and let the player decide again.
    const changed = e instanceof ApiFailure && e.code === 'price_changed' ? (e.body.level as RaceLevelInfo | undefined) : undefined;
    if (changed) ctx.replace(changed);
    const short = e instanceof ApiFailure && e.code === 'not_enough_coins';
    ctx.setNotice({ text: errorText(e), ...(short ? { action: { label: t('Get coins'), run: ctx.onCoins } } : {}) });
    return null;
  }
}

function PlayerList({
  save,
  signedIn,
  onPick,
  onBought,
  onAccount,
  onCoins,
  onCreator,
  setNotice,
}: {
  save: SaveData;
  signedIn: boolean;
  onPick: (id: string) => void;
  onBought: () => void;
  onAccount: () => void;
  onCoins: () => void;
  onCreator: (creatorId: number) => void;
  setNotice: (n: Notice | null) => void;
}) {
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const list = usePlayerLevels(sort);
  const [busy, setBusy] = useState<string | null>(null);
  const sentinel = useSentinel(list.more);

  const open = async (info: RaceLevelInfo) => {
    setBusy(info.id);
    const level = await openPlayerLevel(info, { signedIn, bank: save.bank, onAccount, onCoins, setNotice, replace: list.replace });
    setBusy(null);
    if (level) onBought();
  };

  return (
    <div className="level-list">
      <div className="chip-row level-sorts">
        <button className={`chip${sort === 'top' ? ' on' : ''}`} onClick={() => setSort('top')}>
          <StarIcon filled size={14} /> {t('Top rated')}
        </button>
        <button className={`chip${sort === 'new' ? ' on' : ''}`} onClick={() => setSort('new')}>
          {t('Newest')}
        </button>
        {list.total > 0 && <span className="muted chip-count">{t(list.total === 1 ? '{n} level' : '{n} levels', { n: list.total })}</span>}
      </div>
      {list.levels.map((info) => (
        <PlayerLevelRow
          key={info.id}
          info={info}
          save={save}
          onPick={onPick}
          onCreator={onCreator}
          action={
            drivable(info) ? undefined : (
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
      {list.error && (
        <div className="list-state">
          <p>{list.error}</p>
          <button className="btn btn-small" onClick={list.retry}>
            {t('Try again')}
          </button>
        </div>
      )}
      {!list.error && !list.loading && list.levels.length === 0 && (
        <div className="list-state">
          <p>{t("No players' levels yet. Make the first one in Mine!")}</p>
        </div>
      )}
      {list.loading && <div className="list-state muted">{t('Loading levels…')}</div>}
      <div ref={sentinel} className="list-sentinel" />
    </div>
  );
}

/** Where a level the player made stands, and how its pill looks. */
function standing(info: RaceLevelInfo): [text: string, look: string] {
  if (info.status === 'published') return [t('Listed'), 'pill-on'];
  if (info.status === 'pending') return [t('Waiting for approval'), 'pill-wait'];
  return [info.refused ? t('Not approved') : info.unpublished ? t('Unpublished by an admin') : t('Hidden'), 'pill-off'];
}

function MyList({
  save,
  signedIn,
  onPick,
  onNew,
  onAccount,
  onProfile,
  onCreator,
  setNotice,
}: {
  save: SaveData;
  signedIn: boolean;
  onPick: (id: string) => void;
  onNew: () => void;
  onAccount: () => void;
  /** The player's own profile, as others see it. */
  onProfile: () => void;
  onCreator: (creatorId: number) => void;
  setNotice: (n: Notice | null) => void;
}) {
  const [levels, setLevels] = useState<RaceLevelInfo[]>(myLevels);
  const [stopped, setStopped] = useState(levelsStopped);
  const [loading, setLoading] = useState(signedIn);
  const [busy, setBusy] = useState<string | null>(null);
  const box = useScrollToSelected(levels.length > 0);

  useEffect(
    () =>
      onMyLevels(() => {
        setLevels(myLevels());
        setStopped(levelsStopped());
      }),
    [],
  );
  useEffect(() => {
    if (!signedIn) return;
    setLoading(true);
    refreshMyLevels()
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [signedIn]);

  const toggleListed = async (info: RaceLevelInfo) => {
    setBusy(info.id);
    try {
      const updated = await api.updateLevel(info.id, { status: info.status === 'published' ? 'hidden' : 'published' });
      rememberLevel(updated);
      setNotice({
        text:
          updated.status === 'hidden'
            ? t('“{name}” is hidden. Players who opened it keep it.', { name: updated.name })
            : updated.status === 'pending'
              ? sentForApproval(updated)
              : t('“{name}” is listed again.', { name: updated.name }),
      });
    } catch (e) {
      setNotice({ text: errorText(e) });
    } finally {
      setBusy(null);
    }
  };

  if (!signedIn) {
    return (
      <div className="level-list">
        <div className="list-state make-level">
          <h3>{t('Make your own levels')}</h3>
          <p>{t('Pick a place, shape the hills and set a price. Every time another player opens your level, you get half its price in coins.')}</p>
          <div className="btn-row">
            <button className="btn btn-primary" onClick={onAccount}>
              <UserIcon /> {t('Sign in to make levels')}
            </button>
            <button className="btn" onClick={onNew}>
              {t('Try the editor')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const made = levels.filter((l) => l.mine);
  const bought = levels.filter((l) => !l.mine);
  return (
    <div className="level-list" ref={box}>
      {stopped ? (
        <p className="reset-note">{t('An admin has stopped you from making levels.')}</p>
      ) : (
        <button className="level-new" onClick={onNew}>
          <span className="level-new-plus">+</span>
          <span className="level-new-text">
            <strong>{t('Make a new level')}</strong>
            <span className="muted">{t('Choose the place, hills, mud, gravity and price')}</span>
          </span>
        </button>
      )}
      {made.length > 0 && (
        <h3 className="level-heading level-heading-row">
          <span>{t('Made by you')}</span>
          <button type="button" className="btn btn-ghost btn-small" onClick={onProfile}>
            <UserIcon size={16} /> {t('Your profile')}
          </button>
        </h3>
      )}
      {made.map((info) => (
        <PlayerLevelRow
          key={info.id}
          info={info}
          save={save}
          onPick={onPick}
          extra={
            <div className="level-earned">
              <span className={`pill ${standing(info)[1]}`}>{standing(info)[0]}</span>
              <span>
                <CoinIcon size={14} /> {t('{n} earned', { n: info.earned })}
              </span>
              <span className="muted">
                {t('{n} opened', { n: info.unlocks })}
                {SEP}
                {plays(info.plays)}
              </span>
            </div>
          }
          action={
            <>
              {info.status === 'published' && (
                <ShareButton
                  className="btn-small"
                  iconOnly
                  label={t('Share “{name}”', { name: info.name })}
                  text={() => levelShareText(info.name)}
                  url={() => levelLink(info.id)}
                />
              )}
              {!info.unpublished && info.status !== 'pending' && (
                <button className="btn btn-ghost btn-small" disabled={busy !== null} onClick={() => void toggleListed(info)}>
                  {busy === info.id ? '…' : info.status === 'published' ? t('Hide') : t('List')}
                </button>
              )}
            </>
          }
        />
      ))}
      {bought.length > 0 && <h3 className="level-heading">{t('Opened by you')}</h3>}
      {bought.map((info) => (
        <PlayerLevelRow key={info.id} info={info} save={save} onPick={onPick} onCreator={onCreator} />
      ))}
      {loading && levels.length === 0 && <div className="list-state muted">{t('Loading your levels…')}</div>}
      {!loading && levels.length === 0 && (
        <div className="list-state">
          <p>{t("Levels you make, and players' levels you open, show up here.")}</p>
        </div>
      )}
    </div>
  );
}
