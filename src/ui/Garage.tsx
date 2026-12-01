import { Fragment, useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { sound, type Sfx } from '../game/audio/sound';
import { BRANDS, CARS, getBrand, getCar, type Brand } from '../game/car/carData';
import { MAX_LEVEL, STATS, UPGRADES, applyUpgrades, statBars, upgradeCost, type UpgradeId } from '../game/car/upgrades';
import { buyCar, buyUpgrade, selectCar } from '../progress';
import { levelsFor, loadSave, type SaveData } from '../storage';
import { CarPreview } from './CarPreview';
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
  PlayIcon,
  ShieldIcon,
  SpringIcon,
  TireIcon,
} from './icons';

const UPGRADE_ICONS: Record<UpgradeId, ReactNode> = {
  engine: <EngineIcon />,
  tires: <TireIcon />,
  suspension: <SpringIcon />,
  fuel: <FuelIcon />,
  body: <ShieldIcon />,
};

const pct = (v: number) => `${Math.round(Math.min(1, Math.max(0, v)) * 100)}%`;
const indexOf = (id: string) => Math.max(0, CARS.findIndex((c) => c.cls.id === id));

/** The garage: pick a brand, then one of its models; buy it, upgrade it, drive it. */
export function Garage({ onBack, onDrive }: { onBack: () => void; onDrive: () => void }) {
  const [save, setSave] = useState(loadSave);
  const [index, setIndex] = useState(() => indexOf(getCar(save.selected).cls.id));
  const [flash, setFlash] = useState<UpgradeId | null>(null);
  const [walletKey, setWalletKey] = useState(0);
  const modelStrip = useRef<HTMLDivElement>(null);
  const brandTabs = useRef<HTMLDivElement>(null);

  const car = CARS[index];
  const { cls, body } = car;
  const brand = getBrand(car.brand);
  const models = CARS.filter((c) => c.brand === brand.id);
  const owned = save.owned.includes(cls.id);
  const isSelected = getCar(save.selected).cls.id === cls.id;
  const levels = levelsFor(save, cls.id);
  const now = statBars(applyUpgrades(cls, levels));
  const base = statBars(cls);
  const driving = getCar(save.selected);

  const go = useCallback((dir: number) => setIndex((i) => (i + dir + CARS.length) % CARS.length), []);

  /** A brand's tab: show the model in use if it's that brand's, else its first owned model, else its first. */
  const openBrand = useCallback(
    (b: Brand) => {
      const list = CARS.filter((c) => c.brand === b.id);
      const pick = list.find((c) => c.cls.id === getCar(save.selected).cls.id) ?? list.find((c) => save.owned.includes(c.cls.id)) ?? list[0];
      setIndex(indexOf(pick.cls.id));
    },
    [save],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
        const i = BRANDS.findIndex((b) => b.id === brand.id);
        openBrand(BRANDS[(i + (e.key === 'ArrowDown' ? 1 : -1) + BRANDS.length) % BRANDS.length]);
      } else if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [go, onBack, openBrand, brand.id]);

  // Keep the active brand tab and model chip in view on narrow screens.
  useEffect(() => {
    for (const box of [brandTabs.current, modelStrip.current]) {
      const on = box?.querySelector<HTMLElement>('.on');
      if (box && on) box.scrollTo({ left: on.offsetLeft - box.clientWidth / 2 + on.clientWidth / 2, behavior: 'smooth' });
    }
  }, [index]);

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

  const ownsBrand = (b: Brand) => CARS.some((c) => c.brand === b.id && save.owned.includes(c.cls.id));

  return (
    <div className="overlay overlay-garage">
      <div className="garage">
        <header className="garage-head garage-head-tabs">
          <button className="btn btn-ghost btn-back" onClick={onBack} aria-label="Back">
            <ChevronIcon dir="left" /> <span className="back-label">Back</span>
          </button>
          <h2 className="garage-title">
            <GarageIcon /> Garage
          </h2>
          <div className="brand-tabs" ref={brandTabs} role="tablist" aria-label="Brands">
            {BRANDS.map((b, i) => (
              <Fragment key={b.id}>
                {(i === 0 || BRANDS[i - 1].kind !== b.kind) && (
                  <span className="brand-group" aria-hidden="true" title={b.kind === 'car' ? 'Cars' : 'Motorcycles'}>
                    {b.kind === 'car' ? <CarIcon size={18} /> : <BikeIcon size={18} />}
                  </span>
                )}
                <button
                  role="tab"
                  aria-selected={b.id === brand.id}
                  className={`brand-tab ${b.id === brand.id ? 'on' : ''}`}
                  style={{ '--brand': b.color } as CSSProperties}
                  onClick={() => openBrand(b)}
                >
                  {b.name}
                  {ownsBrand(b) && <i className="brand-owned" aria-label="you have one" />}
                </button>
              </Fragment>
            ))}
          </div>
          <div key={walletKey} className="wallet">
            <CoinIcon /> {save.bank.toLocaleString()}
          </div>
        </header>

        <div className="model-strip" ref={modelStrip} role="tablist" aria-label={`${brand.name} models`}>
          {models.map((m) => {
            const mine = save.owned.includes(m.cls.id);
            const inUse = driving.cls.id === m.cls.id;
            return (
              <button
                key={m.cls.id}
                role="tab"
                aria-selected={m === car}
                className={`model-chip ${m === car ? 'on' : ''} ${mine ? 'mine' : ''}`}
                onClick={() => setIndex(indexOf(m.cls.id))}
              >
                <span className="model-name">{m.body.name}</span>
                {inUse ? (
                  <span className="model-tag tag-use">
                    <CheckIcon size={14} />
                  </span>
                ) : mine ? null : m.cls.price === 0 ? null : (
                  <span className="model-tag">
                    <CoinIcon size={13} /> {m.cls.price.toLocaleString()}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="garage-body">
          <section className="showroom">
            <div className="stage">
              <CarPreview key={body.id} body={body} locked={!owned} />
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
            {!owned && save.bank < cls.price && <span className="need">Collect {(cls.price - save.bank).toLocaleString()} more coins to buy it</span>}
          </section>

          <section className="upgrades">
            <h3>
              Upgrades <span className="muted">· {body.name}</span>
            </h3>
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
          </section>
        </div>
      </div>
    </div>
  );
}
