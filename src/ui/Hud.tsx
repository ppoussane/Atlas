import { memo, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { bus, type Celebration, type HudState, type Toast } from '../bus';
import type { RecordAhead } from '../game/records';
import { num, t } from '../i18n';
import { Dashboard } from './Dashboard';
import { CoinIcon, FlagIcon, FuelIcon, PauseIcon, SwordsIcon, TrophyIcon, WrenchIcon } from './icons';
import { StartLights } from './StartLights';

const EMPTY: HudState = { distance: 0, best: 0, near: null, coins: 0, fuel: 1, health: 1, speedKmh: 0 };

function Gauge({ value, kind, icon }: { value: number; kind: 'fuel' | 'health'; icon: ReactNode }) {
  const pct = Math.max(0, Math.min(1, value));
  const low = pct < (kind === 'fuel' ? 0.22 : 0.3);
  return (
    <div className={`gauge gauge-${kind} ${low ? 'low' : ''}`}>
      <span className="gauge-icon">{icon}</span>
      <div className="gauge-track">
        {/* In steps of about a pixel: the bar is drawn anew only when it looks different. */}
        <div className="gauge-fill" style={{ transform: `scaleX(${Math.round(pct * 200) / 200})` }} />
      </div>
    </div>
  );
}

/** The run's coins; the number jumps as more come in. */
function Coins({ n }: { n: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const before = useRef(n);
  useEffect(() => {
    if (n > before.current) {
      ref.current?.animate(
        [
          { transform: 'scale(1.35)', color: '#ffcf33' },
          { transform: 'none', color: '#fff' },
        ],
        { duration: 250, easing: 'ease-out' },
      );
    }
    before.current = n;
  }, [n]);
  return (
    <div className="coins">
      <CoinIcon />
      <span ref={ref} className="bump">
        {num(n)}
      </span>
    </div>
  );
}

const Toasts = memo(function Toasts() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(
    () =>
      bus.on('game:toast', (t) => {
        setItems((list) => [...list.slice(-2), t]);
        window.setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), 1900);
      }),
    [],
  );
  return (
    <div className="toasts">
      {items.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
});

const CONFETTI_COLORS = ['#ffcf33', '#ff5a36', '#2a9df4', '#3ddc5a', '#ff7ad9', '#ffffff'];

/** A run passed the leaderboard's record or a challenge's distance: a banner and a shower of confetti for a few seconds. */
const CelebrationBanner = memo(function CelebrationBanner() {
  const [shown, setShown] = useState<(Celebration & { id: number }) | null>(null);
  useEffect(() => {
    let timer = 0;
    const off = bus.on('game:celebrate', (c) => {
      setShown({ ...c, id: Date.now() });
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setShown(null), 4200);
    });
    return () => {
      off();
      window.clearTimeout(timer);
    };
  }, []);
  if (!shown) return null;
  return (
    <div key={shown.id} className="celebrate" aria-live="polite">
      <div className="confetti" aria-hidden>
        {Array.from({ length: 36 }, (_, i) => (
          <i
            key={i}
            style={
              {
                left: `${(i * 37) % 100}%`,
                background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
                animationDelay: `${(i % 9) * 0.09}s`,
                animationDuration: `${2.2 + ((i * 13) % 10) / 10}s`,
                '--turn': `${(i * 47) % 360}deg`,
              } as CSSProperties
            }
          />
        ))}
      </div>
      <div className="celebrate-banner">
        <TrophyIcon size={30} />
        <div>
          {shown.kind === 'challenge' ? (
            <>
              <strong>{t('Challenge won!')}</strong>
              <span>{t("You passed {name}'s {n} m", { name: shown.username, n: shown.distance })}</span>
            </>
          ) : (
            <>
              <strong>{t('New leader!')}</strong>
              <span>{t("You passed {name}'s record of {n} m", { name: shown.username, n: shown.distance })}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
});

/** In the last kilometre to the record the run goes for (game/records.ts): how far it still is, in place of the best. */
function RecordNear({ near }: { near: RecordAhead }) {
  const { kind, left: n, username: name } = near;
  return (
    <div className="best record-near">
      {kind === 'challenge' ? <SwordsIcon size={16} /> : <TrophyIcon size={16} />}
      {kind === 'challenge' ? t("{n} m to {name}'s distance", { n, name }) : kind === 'own' ? t('{n} m to the record (yours)', { n }) : t("{n} m to {name}'s record", { n, name })}
    </div>
  );
}

export function Hud({ onPause, showPause }: { onPause: () => void; showPause: boolean }) {
  const [hud, setHud] = useState<HudState>(EMPTY);
  useEffect(() => bus.on('game:hud', setHud), []);

  return (
    <div className="hud">
      <div className="hud-left">
        <Gauge kind="fuel" value={hud.fuel} icon={<FuelIcon />} />
        <Gauge kind="health" value={hud.health} icon={<WrenchIcon />} />
      </div>

      <div className="hud-center">
        <div className="distance">
          {num(hud.distance)}
          <span className="unit">{t('m')}</span>
        </div>
        {/* The player's best; in the last kilometre to the record, how far that one is. */}
        {hud.near ? (
          <RecordNear near={hud.near} />
        ) : hud.best > 0 ? (
          <div className="best">
            <FlagIcon /> {t('Best {n} m', { n: hud.best })}
          </div>
        ) : null}
      </div>

      <div className="hud-right">
        <Coins n={hud.coins} />
        {showPause && (
          <button className="icon-btn" onClick={onPause} aria-label={t('Pause')}>
            <PauseIcon />
          </button>
        )}
      </div>

      <Dashboard />
      <StartLights />
      <Toasts />
      <CelebrationBanner />
    </div>
  );
}
