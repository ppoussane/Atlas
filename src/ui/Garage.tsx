import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sound, type Sfx } from '../game/audio/sound';
import { BRANDS, CARS, getBrand, getCar, type Brand, type CarModel } from '../game/car/carData';
import { COLORS, FACTORY_PAINT, FINISHES, getColor, getFinish, paintedBody, paintShades, type FinishId, type PaintChoice } from '../game/car/paints';
import { MAX_LEVEL, STATS, UPGRADES, applyUpgrades, statBars, upgradeCost, type UpgradeId } from '../game/car/upgrades';
import { buyCar, buyFinish, buyUpgrade, finishesFor, selectCar, setPaint } from '../progress';
import { levelsFor, loadSave, type SaveData } from '../storage';
import { CarPreview, CarThumb } from './CarPreview';
import {
  BikeIcon,
  CarIcon,
  CheckIcon,
  ChevronIcon,
  CoinIcon,
  EngineIcon,
  FuelIcon,
  GarageIcon,
  LockIcon,
  PaintIcon,
  PlayIcon,
  SearchIcon,
  ShieldIcon,
  SpringIcon,
  TireIcon,
  WrenchIcon,
} from './icons';

const UPGRADE_ICONS: Record<UpgradeId, ReactNode> = {
  engine: <EngineIcon />,
  tires: <TireIcon />,
  suspension: <SpringIcon />,
  fuel: <FuelIcon />,
  body: <ShieldIcon />,
};

type Filter = 'all' | 'car' | 'bike' | 'mine';
type Tab = 'upgrades' | 'paint';

const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['car', 'Cars'],
  ['bike', 'Bikes'],
  ['mine', 'Mine'],
];

const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
const samePaint = (a: PaintChoice, b: PaintChoice) => a.color === b.color && a.finish === b.finish;
const brandSize = (b: Brand) => CARS.filter((c) => c.brand === b.id).length;

/** The model last looked at, so coming back to the garage (from the coin store, say) opens it again. */
let lastViewed: string | null = null;

/** Lower case without accents, for searching ("Citroën" matches "citroen"). */
const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

const searchText = (m: CarModel) => {
  const b = getBrand(m.brand);
  return fold(`${b.name} ${m.body.name} ${m.segment} ${b.country} ${m.body.kind === 'bike' ? 'bike motorcycle' : 'car'}`);
};

/** A swatch's background: the colour in the finish, shaded like the bodywork. */
function swatchPaint(colorId: string, finish: FinishId, factory: string): string {
  const hex = getColor(colorId).hex || factory;
  const { light, base, dark } = paintShades(hex, finish);
  if (finish === 'chrome') return `linear-gradient(180deg, ${light} 0%, ${base} 44%, ${dark} 52%, ${base} 80%, ${light} 100%)`;
  return `linear-gradient(160deg, ${light} 0%, ${base} 50%, ${dark} 100%)`;
}

/**
 * The garage: a catalog of every brand and model on the left (it scrolls, and can be searched and filtered, so it
 * keeps working as brands are added), and the chosen model on the right: buy it, drive it, upgrade it, paint it.
 */
export function Garage({ onBack, onDrive, onCoins }: { onBack: () => void; onDrive: () => void; onCoins?: () => void }) {
  const [save, setSave] = useState(loadSave);
  const [viewId, setViewId] = useState(() => getCar(lastViewed ?? save.selected).cls.id);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [tab, setTab] = useState<Tab>('upgrades');
  const [flash, setFlash] = useState<UpgradeId | null>(null);
  const [walletKey, setWalletKey] = useState(0);
  const list = useRef<HTMLDivElement>(null);
  const search = useRef<HTMLInputElement>(null);

  const car = getCar(viewId);
  const { cls, body } = car;
  const brand = getBrand(car.brand);
  const owned = save.owned.includes(cls.id);
  const driving = getCar(save.selected);
  const isSelected = driving.cls.id === cls.id;
  const levels = levelsFor(save, cls.id);
  const now = statBars(applyUpgrades(cls, levels));
  const base = statBars(cls);
  const savedPaint = save.paints[cls.id] ?? FACTORY_PAINT;
  const [trial, setTrial] = useState<PaintChoice>(savedPaint);

  // Another model starts the paint shop from its own paint job.
  useEffect(() => {
    lastViewed = viewId;
    setTrial(loadSave().paints[viewId] ?? FACTORY_PAINT);
  }, [viewId]);

  /** The catalog after the search and the filter, brand by brand. */
  const groups = useMemo(() => {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const shown = CARS.filter((m) => {
      if (filter === 'car' && m.body.kind !== 'car') return false;
      if (filter === 'bike' && m.body.kind !== 'bike') return false;
      if (filter === 'mine' && !save.owned.includes(m.cls.id)) return false;
      const text = searchText(m);
      return words.every((w) => text.includes(w));
    });
    return BRANDS.map((b) => ({ brand: b, models: shown.filter((m) => m.brand === b.id) })).filter((g) => g.models.length > 0);
  }, [query, filter, save.owned]);
  const visible = useMemo(() => groups.flatMap((g) => g.models), [groups]);

  const go = useCallback(
    (dir: number) => {
      if (visible.length === 0) return;
      const i = visible.findIndex((m) => m.cls.id === viewId);
      const next = i < 0 ? 0 : (i + dir + visible.length) % visible.length;
      setViewId(visible[next].cls.id);
    },
    [visible, viewId],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = document.activeElement === search.current;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        go(e.key === 'ArrowDown' ? 1 : -1);
      } else if (e.key === 'Escape') {
        if (typing && query) setQuery('');
        else if (typing) search.current?.blur();
        else onBack();
      } else if (e.key === '/' && !typing) {
        e.preventDefault();
        search.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onBack, query]);

  // Keep the model being looked at in view in the catalog.
  useEffect(() => {
    const row = list.current?.querySelector<HTMLElement>(`[data-car="${viewId}"]`);
    row?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [viewId, groups]);

  const apply = (next: SaveData | null, sfx: Sfx): boolean => {
    if (!next) {
      sound.play('denied');
      return false;
    }
    setSave(next);
    setWalletKey((k) => k + 1);
    sound.play(sfx);
    return true;
  };

  const onBuy = () => apply(buyCar(cls.id), 'buy');
  const onSelect = () => {
    const next = selectCar(cls.id);
    if (next) setSave(next);
  };
  const onUpgrade = (id: UpgradeId) => {
    if (!apply(buyUpgrade(cls.id, id), 'upgrade')) return;
    setFlash(id);
    window.setTimeout(() => setFlash((f) => (f === id ? null : f)), 600);
  };
  const onDriveThis = () => {
    if (owned && !isSelected) selectCar(cls.id);
    onDrive();
  };

  const finishes = finishesFor(save, cls.id);
  const trialFinish = getFinish(trial.finish);
  const finishOwned = finishes.includes(trial.finish);
  const onPaint = () => {
    if (!finishOwned && !apply(buyFinish(cls.id, trial.finish), 'buy')) return;
    const next = setPaint(cls.id, trial);
    if (!next) return void sound.play('denied');
    setSave(next);
    if (finishOwned) sound.play('upgrade');
  };

  // What the stage shows: in the paint shop, the paint being tried; elsewhere, the paint the vehicle has.
  const shown = useMemo(() => paintedBody(body, tab === 'paint' ? trial : savedPaint), [body, tab, trial, savedPaint]);
  const vehicle = body.kind === 'bike' ? 'bike' : 'car';
  const ownedIn = (b: Brand) => CARS.filter((c) => c.brand === b.id && save.owned.includes(c.cls.id)).length;

  return (
    <div className="overlay overlay-garage">
      <div className="garage garage-catalog">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label="Back">
            <ChevronIcon dir="left" /> <span className="back-label">Back</span>
          </button>
          <h2>
            <GarageIcon /> Garage
          </h2>
          {onCoins ? (
            <button key={walletKey} className="wallet wallet-btn" onClick={onCoins} aria-label="Coins: get more">
              <CoinIcon /> {save.bank.toLocaleString()} <span className="wallet-plus">+</span>
            </button>
          ) : (
            <div key={walletKey} className="wallet">
              <CoinIcon /> {save.bank.toLocaleString()}
            </div>
          )}
        </header>

        <div className="catalog-body">
          <section className="catalog" aria-label="Vehicles">
            <label className="catalog-search">
              <SearchIcon />
              <input
                ref={search}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search brands and models"
                aria-label="Search brands and models"
                autoComplete="off"
                spellCheck={false}
                enterKeyHint="search"
              />
            </label>
            <div className="chip-row catalog-filters" role="radiogroup" aria-label="Show">
              {FILTERS.map(([f, label]) => (
                <button key={f} type="button" role="radio" aria-checked={filter === f} className={`chip${filter === f ? ' on' : ''}`} onClick={() => setFilter(f)}>
                  {f === 'car' && <CarIcon size={15} />}
                  {f === 'bike' && <BikeIcon size={15} />}
                  {label}
                </button>
              ))}
            </div>

            <div className="catalog-list" ref={list}>
              {groups.length === 0 && (
                <div className="list-state muted">
                  <p>{filter === 'mine' && !query ? 'Nothing here yet: buy a car or a bike first.' : 'No vehicles match.'}</p>
                  {(query || filter !== 'all') && (
                    <button className="btn btn-small" onClick={() => (setQuery(''), setFilter('all'))}>
                      Show everything
                    </button>
                  )}
                </div>
              )}
              {groups.map(({ brand: b, models }) => {
                const mineHere = ownedIn(b);
                const size = brandSize(b);
                return (
                  <Fragment key={b.id}>
                    <div className="catalog-brand" style={{ '--brand': b.color } as CSSProperties}>
                      <span className="catalog-brand-name">{b.name}</span>
                      <span className="catalog-brand-info">
                        {b.country} · {mineHere > 0 ? `${mineHere} of ${size} yours` : `${size} ${size === 1 ? 'model' : 'models'}`}
                      </span>
                    </div>
                    {models.map((m) => {
                      const mine = save.owned.includes(m.cls.id);
                      const inUse = driving.cls.id === m.cls.id;
                      return (
                        <button
                          key={m.cls.id}
                          data-car={m.cls.id}
                          className={`catalog-row${m.cls.id === viewId ? ' on' : ''}${mine ? ' mine' : ''}`}
                          onClick={() => setViewId(m.cls.id)}
                          aria-current={m.cls.id === viewId}
                        >
                          <CarThumb body={mine ? paintedBody(m.body, save.paints[m.cls.id]) : m.body} locked={!mine} />
                          <span className="catalog-row-text">
                            <span className="catalog-row-name">{m.body.name}</span>
                            <span className="catalog-row-segment">{m.segment}</span>
                          </span>
                          {inUse ? (
                            <span className="model-tag tag-use" title="Your ride">
                              <CheckIcon size={14} />
                            </span>
                          ) : mine ? (
                            <span className="model-tag tag-owned">Yours</span>
                          ) : m.cls.price === 0 ? (
                            <span className="model-tag">Free</span>
                          ) : (
                            <span className={`model-tag${save.bank < m.cls.price ? ' tag-short' : ''}`}>
                              <CoinIcon size={13} /> {m.cls.price.toLocaleString()}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </Fragment>
                );
              })}
            </div>
          </section>

          <section className="detail" aria-label={`${brand.name} ${body.name}`}>
            <div className="stage">
              <CarPreview key={body.id} body={shown} locked={!owned && tab !== 'paint'} />
              <button className="stage-nav prev" onClick={() => go(-1)} aria-label="Previous model">
                <ChevronIcon dir="left" />
              </button>
              <button className="stage-nav next" onClick={() => go(1)} aria-label="Next model">
                <ChevronIcon dir="right" />
              </button>
              {!owned && (
                <div className="stage-tag tag-locked">
                  <LockIcon /> Locked
                </div>
              )}
              {isSelected && (
                <div className="stage-tag tag-mine">
                  <CheckIcon /> Your ride
                </div>
              )}
            </div>

            <div className="car-title">
              <span className="car-name">
                <span className="car-brand" style={{ color: brand.color }}>
                  {brand.name}
                </span>{' '}
                {body.name}
              </span>
              <span className="car-class">{car.segment}</span>
            </div>

            <div className="showroom-action">
              {owned ? (
                <>
                  {!isSelected && (
                    <button className="btn btn-small" onClick={onSelect}>
                      <CheckIcon /> Use
                    </button>
                  )}
                  <button className="btn btn-primary btn-drive" onClick={onDriveThis}>
                    <PlayIcon /> Drive
                  </button>
                </>
              ) : (
                <>
                  <button className="btn btn-buy" onClick={onBuy} disabled={save.bank < cls.price}>
                    Buy <CoinIcon size={18} /> {cls.price.toLocaleString()}
                  </button>
                  <button className="btn btn-ghost btn-small btn-drive-other" onClick={onDrive} title={`Drive the ${driving.body.name}`}>
                    <PlayIcon size={18} /> {driving.body.name}
                  </button>
                </>
              )}
            </div>
            {!owned && save.bank < cls.price && (
              <span className="need">
                Collect {(cls.price - save.bank).toLocaleString()} more coins to buy it
                {onCoins && (
                  <>
                    {' '}
                    or{' '}
                    <button className="link-btn" onClick={onCoins}>
                      get coins
                    </button>
                  </>
                )}
              </span>
            )}

            <div className="segmented detail-tabs" role="tablist">
              <button type="button" role="tab" aria-selected={tab === 'upgrades'} className={tab === 'upgrades' ? 'on' : ''} onClick={() => setTab('upgrades')}>
                <WrenchIcon size={16} /> Upgrades
              </button>
              <button type="button" role="tab" aria-selected={tab === 'paint'} className={tab === 'paint' ? 'on' : ''} onClick={() => setTab('paint')}>
                <PaintIcon size={16} /> Paint
              </button>
            </div>

            {tab === 'upgrades' ? (
              <div className="detail-pane" role="tabpanel">
                <div className="stats">
                  {STATS.map((s) => (
                    <Fragment key={s.id}>
                      <span className="stat-name">{s.name}</span>
                      <div className="stat-bar">
                        <div className="stat-boost" style={{ width: pct(now[s.id]) }} />
                        <div className="stat-base" style={{ width: pct(base[s.id]) }} />
                      </div>
                    </Fragment>
                  ))}
                </div>
                {UPGRADES.map((u) => {
                  const level = levels[u.id];
                  const maxed = level >= MAX_LEVEL;
                  const cost = upgradeCost(cls, level);
                  const short = save.bank < cost;
                  return (
                    <div key={u.id} className={`upgrade ${flash === u.id ? 'flash' : ''} ${owned ? '' : 'disabled'}`}>
                      <span className={`upgrade-icon icon-${u.id}`}>{UPGRADE_ICONS[u.id]}</span>
                      <div className="upgrade-info">
                        <div className="upgrade-name">{u.name}</div>
                        <div className="upgrade-desc">{u.desc}</div>
                        <div className="pips">
                          {Array.from({ length: MAX_LEVEL }, (_, i) => (
                            <span key={i} className={i < level ? 'pip on' : 'pip'} />
                          ))}
                        </div>
                      </div>
                      <button
                        className={`btn btn-upgrade ${maxed ? 'maxed' : ''} ${short && !maxed ? 'short' : ''}`}
                        disabled={!owned || maxed || short}
                        onClick={() => onUpgrade(u.id)}
                        aria-label={maxed ? `${u.name} fully upgraded` : `Upgrade ${u.name} for ${cost} coins`}
                      >
                        {maxed ? (
                          'MAX'
                        ) : (
                          <>
                            <CoinIcon size={16} /> {cost.toLocaleString()}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
                {!owned && (
                  <p className="locked-note">
                    <LockIcon /> Buy the {body.name} to upgrade it.
                  </p>
                )}
              </div>
            ) : (
              <div className="detail-pane paint-shop" role="tabpanel">
                <span className="editor-label">Finish</span>
                <div className="finish-list">
                  {FINISHES.map((f) => {
                    const has = owned && finishes.includes(f.id);
                    return (
                      <button
                        key={f.id}
                        type="button"
                        className={`finish${trial.finish === f.id ? ' on' : ''}`}
                        onClick={() => setTrial((t) => ({ ...t, finish: f.id }))}
                        aria-pressed={trial.finish === f.id}
                        title={f.desc}
                      >
                        <span className={`finish-sample finish-${f.id}`} style={{ background: swatchPaint(trial.color, f.id, body.paint.base) }} />
                        <span className="finish-name">{f.name}</span>
                        <span className="finish-price">
                          {f.price === 0 ? (
                            'Free'
                          ) : has ? (
                            <>
                              <CheckIcon size={12} /> Yours
                            </>
                          ) : (
                            <>
                              <CoinIcon size={12} /> {f.price.toLocaleString()}
                            </>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <span className="editor-label">
                  Colour <b>{trial.color === 'factory' ? 'Factory' : getColor(trial.color).name}</b>
                </span>
                <div className="swatches" role="radiogroup" aria-label="Colour">
                  {COLORS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      role="radio"
                      aria-checked={trial.color === c.id}
                      aria-label={c.id === 'factory' ? 'Factory colour' : c.name}
                      title={c.id === 'factory' ? 'Factory colour' : c.name}
                      className={`swatch${trial.color === c.id ? ' on' : ''}${c.id === 'factory' ? ' swatch-factory' : ''}`}
                      style={{ background: swatchPaint(c.id, trial.finish, body.paint.base) }}
                      onClick={() => setTrial((t) => ({ ...t, color: c.id }))}
                    />
                  ))}
                </div>

                <div className="paint-action">
                  {!owned ? (
                    <p className="locked-note">
                      <LockIcon /> Try any paint here. Buy the {body.name} to paint it.
                    </p>
                  ) : samePaint(trial, savedPaint) ? (
                    <span className="paint-current">
                      <CheckIcon /> Your {vehicle} is painted like this
                    </span>
                  ) : finishOwned ? (
                    <>
                      <button className="btn btn-primary" onClick={onPaint}>
                        <PaintIcon /> Paint it
                      </button>
                      <button className="link-btn" onClick={() => setTrial(savedPaint)}>
                        Undo
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-buy" onClick={onPaint} disabled={save.bank < trialFinish.price}>
                        {trialFinish.name} paint <CoinIcon size={18} /> {trialFinish.price.toLocaleString()}
                      </button>
                      <span className="need">
                        {save.bank < trialFinish.price
                          ? `Collect ${(trialFinish.price - save.bank).toLocaleString()} more coins for it`
                          : `Then every colour in ${trialFinish.name.toLowerCase()} is free for this ${vehicle}`}
                      </span>
                    </>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
