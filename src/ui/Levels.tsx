import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { sound } from '../game/audio/sound';
import { LEVELS, getLevel, starsFor, type LevelDef } from '../game/levels';
import type { UserLevelSettings } from '../game/userLevels';
import { isUserLevelId } from '../game/userLevels';
import { api, ApiFailure } from '../net/api';
import { drivable, levelDef, myLevels, onMyLevels, refreshMyLevels, rememberLevel } from '../net/levels';
import { flushSave, takeServerSave } from '../net/sync';
import type { RaceLevelInfo, RaceLevelSort } from '../net/types';
import { selectLevel, unlockLevel } from '../progress';
import { loadSave, type SaveData } from '../storage';
import { useAccount } from './Account';
import { CheckIcon, ChevronIcon, CoinIcon, GiftIcon, LockIcon, MapIcon, PlayIcon, StarIcon, UserIcon } from './icons';
import { LevelEditor } from './LevelEditor';
import { LevelPreview } from './LevelPreview';

export type LevelsTab = 'atlas' | 'players' | 'mine';

const PAGE = 30;

interface Notice {
  text: string;
  /** A button next to the message. */
  action?: { label: string; run: () => void };
}

const errorText = (e: unknown): string => (e instanceof ApiFailure ? e.message : e instanceof Error ? e.message : 'Something went wrong. Try again.');

/** "1 play", "12 plays". */
const counted = (n: number, word: string): string => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;

/** The tab last open, so coming back (from the coin store, say) shows it again. */
let lastTab: LevelsTab | null = null;

export function Levels({
  onBack,
  onDrive,
  onTestDrive,
  onAccount,
  onCoins,
  startTab,
  startInEditor = false,
}: {
  onBack: () => void;
  onDrive: () => void;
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
  const setTab = (t: LevelsTab) => {
    lastTab = t;
    setTabState(t);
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
          setNotice({ text: `“${info.name}” is out! Other players can find it in Players' levels.` });
        }}
      />
    );
  }

  return (
    <div className="overlay overlay-garage">
      <div className="garage levels">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label="Back">
            <ChevronIcon dir="left" /> <span className="back-label">Back</span>
          </button>
          <div className="level-tabs" role="tablist">
            {(
              [
                ['atlas', 'Road Atlas'],
                ['players', "Players'"],
                ['mine', 'Mine'],
              ] as const
            ).map(([t, label]) => (
              <button key={t} type="button" role="tab" aria-selected={tab === t} className={`level-tab${tab === t ? ' on' : ''}`} onClick={() => setTab(t)}>
                {t === 'atlas' ? <MapIcon size={18} /> : t === 'players' ? <StarIcon filled size={18} /> : <UserIcon size={18} />}
                <span>{label}</span>
              </button>
            ))}
          </div>
          <button key={walletKey} className="wallet wallet-btn" onClick={onCoins} aria-label="Coins: get more">
            <CoinIcon /> {save.bank.toLocaleString()} <span className="wallet-plus">+</span>
          </button>
        </header>

        {tab === 'atlas' && <AtlasList save={save} onPick={pick} onChange={bump} />}
        {tab === 'players' && <PlayerList save={save} signedIn={!!account} onPick={pick} onBought={bump} onAccount={() => onAccount()} onCoins={onCoins} setNotice={setNotice} />}
        {tab === 'mine' && <MyList save={save} signedIn={!!account} onPick={pick} onNew={() => setEditing(true)} onAccount={() => onAccount()} setNotice={setNotice} />}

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
              ? "Earn stars by reaching each level's goal distances."
              : tab === 'players'
                ? 'Levels made by players. Open one with coins: its maker gets half.'
                : 'Make your own levels, and earn coins when other players open them.'}
          </span>
          <button className="btn btn-primary btn-drive" onClick={onDrive}>
            <PlayIcon /> Drive in {current.name}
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
        if (!locked && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onPick();
        }
      }}
      aria-label={`${def.name}, ${def.place}${locked ? ', locked' : ''}${selected ? ', selected' : ''}`}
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
            <CheckIcon /> Selected
          </span>
        )}
        {!selected && tags}
      </div>
      <div className="level-row-body">
        <div className="level-name">{def.name}</div>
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
          <GiftIcon size={20} /> Pick one level to unlock for free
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
                  <GiftIcon size={14} /> Free pick
                </span>
              ) : undefined
            }
            details={
              <>
                <div className="level-place">
                  {level.place} · <span className="level-feature">{level.feature}</span>
                </div>
                {unlocked && (
                  <div className="level-progress">
                    <Stars filled={starsFor(level, best)} />
                    <span className="muted">{best > 0 ? `Best ${best.toLocaleString()} m` : 'Not driven yet'}</span>
                  </div>
                )}
              </>
            }
            action={
              unlocked ? undefined : (
                <div className="level-buy">
                  {freePick && (
                    <button className="btn btn-free btn-small" onClick={() => unlock(level.id, true)}>
                      <GiftIcon size={16} /> Free
                    </button>
                  )}
                  <button className="btn btn-buy btn-small" disabled={save.bank < level.price} onClick={() => unlock(level.id, false)}>
                    <CoinIcon size={16} /> {level.price.toLocaleString()}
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
  if (info.ratings === 0) return <span className="level-rating level-rating-new">New</span>;
  return (
    <span className="level-rating" title={`${info.rating} stars from ${info.ratings} player${info.ratings === 1 ? '' : 's'}`}>
      <StarIcon filled size={14} /> {info.rating.toFixed(1)} <span className="muted">({info.ratings.toLocaleString()})</span>
    </span>
  );
}

/** One player's level in a list. */
function PlayerLevelRow({ info, save, onPick, action, extra }: { info: RaceLevelInfo; save: SaveData; onPick: (id: string) => void; action?: ReactNode; extra?: ReactNode }) {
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
      tags={info.mine ? <span className="stage-tag tag-maker">Yours</span> : undefined}
      details={
        <>
          <div className="level-place">
            {info.mine ? def.place : `${def.place} · by ${info.creator.username}`} · <span className="level-feature">{def.feature}</span>
          </div>
          <div className="level-progress">
            <Rating info={info} />
            {open ? (
              <span className="muted level-best">
                <Stars filled={starsFor(def, best)} size={13} /> {best > 0 ? `Best ${best.toLocaleString()} m` : 'Not driven yet'}
              </span>
            ) : (
              <span className="muted">{counted(info.plays, 'play')}</span>
            )}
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

function PlayerList({
  save,
  signedIn,
  onPick,
  onBought,
  onAccount,
  onCoins,
  setNotice,
}: {
  save: SaveData;
  signedIn: boolean;
  onPick: (id: string) => void;
  onBought: () => void;
  onAccount: () => void;
  onCoins: () => void;
  setNotice: (n: Notice | null) => void;
}) {
  const [sort, setSort] = useState<'top' | 'new'>('top');
  const list = usePlayerLevels(sort);
  const [busy, setBusy] = useState<string | null>(null);
  const sentinel = useSentinel(list.more);

  const open = async (info: RaceLevelInfo) => {
    if (!signedIn) {
      setNotice({ text: "Sign in to open players' levels: they stay in your account.", action: { label: 'Sign in', run: onAccount } });
      return;
    }
    if (save.bank < info.price) {
      sound.play('denied');
      setNotice({ text: `You need ${(info.price - save.bank).toLocaleString()} more coins to open “${info.name}”.`, action: { label: 'Get coins', run: onCoins } });
      return;
    }
    setBusy(info.id);
    try {
      // The server can only spend coins it knows about: send this device's first.
      if (!(await flushSave())) throw new Error("You're offline. Connect to the internet to open levels.");
      const res = await api.unlockLevel(info.id, info.price);
      takeServerSave(res.save);
      rememberLevel(res.level);
      list.replace(res.level);
      selectLevel(res.level.id);
      onBought();
      sound.play('buy');
    } catch (e) {
      sound.play('denied');
      // The creator changed the price since the list loaded: show the new one, and let the player decide again.
      const level = e instanceof ApiFailure && e.code === 'price_changed' ? (e.body.level as RaceLevelInfo | undefined) : undefined;
      if (level) list.replace(level);
      const short = e instanceof ApiFailure && e.code === 'not_enough_coins';
      setNotice({ text: errorText(e), ...(short ? { action: { label: 'Get coins', run: onCoins } } : {}) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="level-list">
      <div className="chip-row level-sorts">
        <button className={`chip${sort === 'top' ? ' on' : ''}`} onClick={() => setSort('top')}>
          <StarIcon filled size={14} /> Top rated
        </button>
        <button className={`chip${sort === 'new' ? ' on' : ''}`} onClick={() => setSort('new')}>
          Newest
        </button>
        {list.total > 0 && <span className="muted chip-count">{counted(list.total, 'level')}</span>}
      </div>
      {list.levels.map((info) => (
        <PlayerLevelRow
          key={info.id}
          info={info}
          save={save}
          onPick={onPick}
          action={
            drivable(info) ? undefined : (
              <button className="btn btn-buy btn-small" disabled={busy !== null} onClick={() => void open(info)} aria-label={`Open for ${info.price} coins`}>
                {busy === info.id ? (
                  '…'
                ) : (
                  <>
                    <CoinIcon size={16} /> {info.price.toLocaleString()}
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
            Try again
          </button>
        </div>
      )}
      {!list.error && !list.loading && list.levels.length === 0 && (
        <div className="list-state">
          <p>No players' levels yet. Make the first one in Mine!</p>
        </div>
      )}
      {list.loading && <div className="list-state muted">Loading levels…</div>}
      <div ref={sentinel} className="list-sentinel" />
    </div>
  );
}

function MyList({
  save,
  signedIn,
  onPick,
  onNew,
  onAccount,
  setNotice,
}: {
  save: SaveData;
  signedIn: boolean;
  onPick: (id: string) => void;
  onNew: () => void;
  onAccount: () => void;
  setNotice: (n: Notice | null) => void;
}) {
  const [levels, setLevels] = useState<RaceLevelInfo[]>(myLevels);
  const [loading, setLoading] = useState(signedIn);
  const [busy, setBusy] = useState<string | null>(null);
  const box = useScrollToSelected(levels.length > 0);

  useEffect(() => onMyLevels(() => setLevels(myLevels())), []);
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
      setNotice({ text: updated.status === 'hidden' ? `“${updated.name}” is hidden. Players who opened it keep it.` : `“${updated.name}” is listed again.` });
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
          <h3>Make your own levels</h3>
          <p>Pick a place, shape the hills and set a price. Every time another player opens your level, you get half its price in coins.</p>
          <div className="btn-row">
            <button className="btn btn-primary" onClick={onAccount}>
              <UserIcon /> Sign in to make levels
            </button>
            <button className="btn" onClick={onNew}>
              Try the editor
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
      <button className="level-new" onClick={onNew}>
        <span className="level-new-plus">+</span>
        <span className="level-new-text">
          <strong>Make a new level</strong>
          <span className="muted">Choose the place, hills, mud, gravity and price</span>
        </span>
      </button>
      {made.length > 0 && <h3 className="level-heading">Made by you</h3>}
      {made.map((info) => (
        <PlayerLevelRow
          key={info.id}
          info={info}
          save={save}
          onPick={onPick}
          extra={
            <div className="level-earned">
              <span className={`pill ${info.status === 'published' ? 'pill-on' : 'pill-off'}`}>{info.status === 'published' ? 'Listed' : 'Hidden'}</span>
              <span>
                <CoinIcon size={14} /> {info.earned.toLocaleString()} earned
              </span>
              <span className="muted">
                {info.unlocks.toLocaleString()} opened · {counted(info.plays, 'play')}
              </span>
            </div>
          }
          action={
            <button className="btn btn-ghost btn-small" disabled={busy !== null} onClick={() => void toggleListed(info)}>
              {busy === info.id ? '…' : info.status === 'published' ? 'Hide' : 'List'}
            </button>
          }
        />
      ))}
      {bought.length > 0 && <h3 className="level-heading">Opened by you</h3>}
      {bought.map((info) => (
        <PlayerLevelRow key={info.id} info={info} save={save} onPick={onPick} />
      ))}
      {loading && levels.length === 0 && <div className="list-state muted">Loading your levels…</div>}
      {!loading && levels.length === 0 && (
        <div className="list-state">
          <p>Levels you make, and players' levels you open, show up here.</p>
        </div>
      )}
    </div>
  );
}
