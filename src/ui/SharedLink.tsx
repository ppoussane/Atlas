// What a shared link opens (links.ts). In a browser: the level, with the ways to get the app or to play right here
// (Landing). Then, and straight away in the installed game: the level with what the player can do with it
// (SharedLevel): drive it, have their one free run on it, or unlock it.

import { useEffect, useState } from 'react';
import { GAME_TITLE } from '../config';
import { sound } from '../game/audio/sound';
import { LEVELS, starsFor, type LevelDef } from '../game/levels';
import { isUserLevelId } from '../game/userLevels';
import { num, t } from '../i18n';
import { hasTrial, spendTrial, STORES, type OpenedLink } from '../links';
import { api, ApiFailure } from '../net/api';
import { drivable, levelDef, rememberLevel } from '../net/levels';
import { currentAccount } from '../net/session';
import type { RaceLevelInfo } from '../net/types';
import { selectLevel, unlockLevel } from '../progress';
import { loadSave } from '../storage';
import { useAccount } from './Account';
import { CoinIcon, GiftIcon, HomeIcon, PhoneIcon, PlayIcon, StarIcon, UserIcon } from './icons';
import { LevelPreview } from './LevelPreview';
import { errorText, levelName, openPlayerLevel, type Notice } from './Levels';
import { ReportLevel } from './ReportLevel';

/** Between the details on a line (a middle dot; Persian has its comma). */
const SEP = t(' · ');

type Linked = { state: 'loading' } | { state: 'ready'; def: LevelDef; info: RaceLevelInfo | null } | { state: 'missing' } | { state: 'error'; message: string };

/** Players' levels asked for, so the card after the landing page doesn't ask again (per account: purchases differ). */
const asked = new Map<string, Promise<RaceLevelInfo>>();

function fetchLevel(id: string): Promise<RaceLevelInfo> {
  const key = `${currentAccount()?.user.id ?? 0}:${id}`;
  let answer = asked.get(key);
  if (!answer) {
    answer = api.level(id);
    asked.set(key, answer);
    answer.catch(() => asked.delete(key));
  }
  return answer;
}

/** The level a link names: one of the game's at once, a player's from the server. */
function useLinkedLevel(levelId: string): { linked: Linked; retry: () => void; update: (info: RaceLevelInfo) => void } {
  const builtIn = LEVELS.find((l) => l.id === levelId) ?? null;
  const [linked, setLinked] = useState<Linked>(() =>
    builtIn ? { state: 'ready', def: builtIn, info: null } : isUserLevelId(levelId) ? { state: 'loading' } : { state: 'missing' },
  );
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (builtIn || !isUserLevelId(levelId)) return;
    let live = true;
    setLinked({ state: 'loading' });
    fetchLevel(levelId).then(
      (info) => live && setLinked(info.status === 'removed' ? { state: 'missing' } : { state: 'ready', def: levelDef(info), info }),
      (e: unknown) => live && setLinked(e instanceof ApiFailure && e.status === 404 ? { state: 'missing' } : { state: 'error', message: errorText(e) }),
    );
    return () => {
      live = false;
    };
  }, [levelId, attempt, builtIn]);

  return {
    linked,
    retry: () => setAttempt((n) => n + 1),
    update: (info) => setLinked({ state: 'ready', def: levelDef(info), info }),
  };
}

/** The level's picture, name and details (left in the cards below). */
function LevelSummary({ linked, link, onCreator }: { linked: Linked; link: OpenedLink; onCreator?: (creatorId: number) => void }) {
  if (linked.state !== 'ready') {
    return (
      <div className="shared-art">
        <div className="shared-thumb shared-thumb-empty" />
        <h2 className="shared-name">{t(GAME_TITLE)}</h2>
      </div>
    );
  }
  const { def, info } = linked;
  return (
    <div className="shared-art">
      <div className="shared-thumb">
        <LevelPreview theme={def.theme} settings={info?.settings} />
      </div>
      <h2 className="shared-name">{levelName(def)}</h2>
      <p className="shared-place">
        {t(def.place)}
        {SEP}
        <span className="level-feature">{t(def.feature)}</span>
      </p>
      {info && (
        <p className="shared-by">
          {onCreator ? (
            <button type="button" className="link-btn" onClick={() => onCreator(info.creator.id)}>
              <UserIcon size={15} /> {t('by {name}', { name: info.creator.username })}
            </button>
          ) : (
            <span>{t('by {name}', { name: info.creator.username })}</span>
          )}
          {info.ratings > 0 && (
            <span className="level-rating">
              <StarIcon filled size={14} /> {num(info.rating, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="muted">({num(info.ratings)})</span>
            </span>
          )}
          {onCreator && <ReportLevel info={info} text />}
        </p>
      )}
      {link.distance !== null && <p className="shared-challenge">{t('Your friend drove {n} m here. Can you go further?', { n: link.distance })}</p>}
    </div>
  );
}

/** The app's two stores. Until it's published there, each says "soon" (and pressing it tells `onSoon`). */
export function StoreButtons({ onSoon }: { onSoon: (text: string) => void }) {
  return (
    <div className="store-row">
      {STORES.map((store) =>
        store.url ? (
          <a key={store.id} className={`store-btn store-${store.id}`} href={store.url} target="_blank" rel="noopener noreferrer">
            <PhoneIcon size={18} />
            <span className="store-name">{t(store.name)}</span>
          </a>
        ) : (
          <button
            key={store.id}
            type="button"
            className={`store-btn store-${store.id} store-soon`}
            onClick={() => onSoon(t('Jaddeh is coming to {store} soon.', { store: t(store.name) }))}
          >
            <PhoneIcon size={18} />
            <span className="store-name">{t(store.name)}</span>
            <span className="soon-tag">{t('Soon')}</span>
          </button>
        ),
      )}
    </div>
  );
}

/** A link opened in a browser: get the app, or play right here. */
export function Landing({ link, onPlay }: { link: OpenedLink; onPlay: () => void }) {
  const { linked } = useLinkedLevel(link.levelId);
  const [soon, setSoon] = useState<string | null>(null);
  return (
    <div className="overlay overlay-dim">
      <div className="card card-shared">
        <LevelSummary linked={linked} link={link} />
        <div className="shared-side">
          <div className="logo logo-shared">
            <span className="logo-a">{t(GAME_TITLE)}</span>
          </div>
          <p className="shared-lead">{t('Get the game on your phone, or play right here in your browser.')}</p>
          <StoreButtons onSoon={setSoon} />
          <button className="btn btn-primary btn-big" onClick={onPlay} autoFocus>
            <PlayIcon /> {t('Play online')}
          </button>
          <p className="sub" role="status">
            {soon ?? t('No install needed: it plays in this browser.')}
          </p>
        </div>
      </div>
    </div>
  );
}

/** The level a link named, and what the player can do with it. */
export function SharedLevel({
  link,
  onDrive,
  onTrial,
  onAccount,
  onCoins,
  onCreator,
  onClose,
}: {
  link: OpenedLink;
  /** Drives the level just selected. */
  onDrive: () => void;
  /** The free run on a level the player can't drive yet. */
  onTrial: (def: LevelDef) => void;
  onAccount: () => void;
  onCoins: () => void;
  onCreator: (creatorId: number) => void;
  onClose: () => void;
}) {
  const { linked, retry, update } = useLinkedLevel(link.levelId);
  const { account } = useAccount();
  const [save, setSave] = useState(loadSave);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [busy, setBusy] = useState(false);
  const id = link.levelId;

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 7000);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const ready = linked.state === 'ready' ? linked : null;
  const builtIn = !isUserLevelId(id);
  const canDrive = !!ready && (builtIn ? save.levels.includes(id) : !!ready.info && drivable(ready.info));
  const trial = !!ready && !canDrive && hasTrial(id);
  const best = save.levelBest[id] ?? 0;
  const freePick = save.freeLevel === null;

  const drive = () => {
    // A player's level they made or bought: make sure the game knows it before picking it.
    if (ready?.info) rememberLevel(ready.info);
    if (!selectLevel(id)) return sound.play('denied');
    onDrive();
  };

  const tryFree = () => {
    if (!ready) return;
    spendTrial(id);
    onTrial(ready.def);
  };

  const unlock = (free: boolean) => {
    const next = unlockLevel(id, free);
    if (!next) return sound.play('denied');
    sound.play('buy');
    setSave(next);
  };

  const open = async (info: RaceLevelInfo) => {
    setBusy(true);
    await openPlayerLevel(info, { signedIn: !!account, bank: save.bank, onAccount, onCoins, setNotice, replace: update });
    setBusy(false);
    setSave(loadSave());
  };

  return (
    <div className="overlay overlay-dim">
      <div className="card card-shared">
        <LevelSummary linked={linked} link={link} onCreator={onCreator} />
        <div className="shared-side">
          {linked.state === 'loading' && <p className="list-state muted">{t('Loading the level…')}</p>}
          {linked.state === 'missing' && <p className="list-state">{t("This level isn't available anymore.")}</p>}
          {linked.state === 'error' && (
            <div className="list-state">
              <p>{linked.message}</p>
              <button className="btn btn-small" onClick={retry}>
                {t('Try again')}
              </button>
            </div>
          )}
          {ready && (
            <>
              <div className="result-stars shared-goals" title={t('Goals: {a} m, {b} m, {c} m', { a: ready.def.goals[0], b: ready.def.goals[1], c: ready.def.goals[2] })}>
                {ready.def.goals.map((g, i) => (
                  <span key={g} className="result-star">
                    <StarIcon size={26} filled={i < starsFor(ready.def, best)} />
                    <small>{t('{n} m', { n: g })}</small>
                  </span>
                ))}
              </div>
              <p className="sub">{best > 0 ? t('Your best here: {n} m', { n: best }) : t('Not driven yet')}</p>
              {canDrive ? (
                <button className="btn btn-primary btn-big" onClick={drive} autoFocus>
                  <PlayIcon /> {t('Drive')}
                </button>
              ) : (
                <>
                  {trial && (
                    <button className="btn btn-primary btn-big" onClick={tryFree} autoFocus>
                      <PlayIcon /> {t('Drive it free once')}
                    </button>
                  )}
                  <div className="shared-unlock">
                    <span className="sub">{trial ? t('Then unlock it to drive it any time:') : t('Unlock it to drive it here:')}</span>
                    <div className="level-buy">
                      {builtIn && freePick && (
                        <button className="btn btn-free btn-small" onClick={() => unlock(true)}>
                          <GiftIcon size={16} /> {t('Free')}
                        </button>
                      )}
                      {builtIn ? (
                        <button className="btn btn-buy btn-small" disabled={save.bank < ready.def.price} onClick={() => unlock(false)}>
                          <CoinIcon size={16} /> {num(ready.def.price)}
                        </button>
                      ) : (
                        ready.info && (
                          <button
                            className="btn btn-buy btn-small"
                            disabled={busy}
                            onClick={() => void open(ready.info!)}
                            aria-label={t('Open for {n} coins', { n: ready.info.price })}
                          >
                            {busy ? (
                              '…'
                            ) : (
                              <>
                                <CoinIcon size={16} /> {num(ready.info.price)}
                              </>
                            )}
                          </button>
                        )
                      )}
                    </div>
                    <button type="button" className="link-btn shared-wallet" onClick={onCoins}>
                      {t('You have {n} coins', { n: save.bank })}
                    </button>
                  </div>
                </>
              )}
            </>
          )}
          {notice && (
            <div className="level-notice shared-notice" role="status">
              <span>{notice.text}</span>
              {notice.action && (
                <button className="btn btn-small btn-primary" onClick={notice.action.run}>
                  {notice.action.label}
                </button>
              )}
            </div>
          )}
          <button className="btn btn-ghost" onClick={onClose}>
            <HomeIcon /> {t('Main menu')}
          </button>
        </div>
      </div>
    </div>
  );
}
