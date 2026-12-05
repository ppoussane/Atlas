import { useEffect, useMemo, useRef, useState } from 'react';
import { sound } from '../game/audio/sound';
import type { LevelDef } from '../game/levels';
import {
  cleanLevelName,
  cleanSettings,
  DEFAULT_PRICE,
  DEFAULT_SETTINGS,
  featureOf,
  goalsFor,
  GRAVITIES,
  LEVEL_PRICES,
  LEVEL_THEMES,
  NAME_MAX,
  NAME_MIN,
  RANGES,
  randomSeed,
  SPEED_BUMP_OPTIONS,
  themeById,
  userLevelDef,
  type UserLevelSettings,
} from '../game/userLevels';
import { api, ApiFailure } from '../net/api';
import { rememberLevel } from '../net/levels';
import type { RaceLevelInfo } from '../net/types';
import { useAccount } from './Account';
import { ChevronIcon, CoinIcon, FlagIcon, PlayIcon, UserIcon } from './icons';
import { LevelPreview } from './LevelPreview';

/** The level being made, kept on the device so it survives a test drive or a closed tab. */
interface Draft {
  name: string;
  price: number;
  settings: UserLevelSettings;
}

const DRAFT_KEY = 'road-atlas.draft';

const freshDraft = (): Draft => ({ name: '', price: DEFAULT_PRICE, settings: { ...DEFAULT_SETTINGS, seed: randomSeed() } });

function loadDraft(): Draft {
  try {
    const raw = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null;
    const settings = raw ? cleanSettings(raw.settings) : null;
    if (!raw || !settings) return freshDraft();
    return {
      name: typeof raw.name === 'string' ? raw.name.slice(0, NAME_MAX) : '',
      price: (LEVEL_PRICES as readonly number[]).includes(raw.price as number) ? (raw.price as number) : DEFAULT_PRICE,
      settings,
    };
  } catch {
    return freshDraft();
  }
}

function saveDraft(d: Draft | null): void {
  try {
    if (d) localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Storage blocked: the draft lasts until the page closes.
  }
}

/** The draft as the game drives it in a test drive. */
export const draftLevel = (d: Draft): LevelDef =>
  userLevelDef({ id: 'test-drive', name: cleanLevelName(d.name) ?? 'Test drive', creator: '', price: d.price, settings: d.settings });

function Slider({
  label,
  value,
  range,
  low,
  high,
  show,
  onChange,
}: {
  label: string;
  value: number;
  range: { min: number; max: number; step: number };
  low: string;
  high: string;
  show: (v: number) => string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="editor-slider">
      <span className="editor-label">
        {label} <b>{show(value)}</b>
      </span>
      <input type="range" min={range.min} max={range.max} step={range.step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
      <span className="editor-ends">
        <span>{low}</span>
        <span>{high}</span>
      </span>
    </label>
  );
}

function Choice<T extends string | number>({ value, options, onChange }: { value: T; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="editor-choice" role="radiogroup">
      {options.map(([v, label]) => (
        <button key={String(v)} type="button" role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(v)}>
          {label}
        </button>
      ))}
    </div>
  );
}

const times = (v: number) => `×${v.toFixed(2).replace(/0$/, '')}`;

export function LevelEditor({
  onClose,
  onTestDrive,
  onPublished,
  onAccount,
}: {
  onClose: () => void;
  onTestDrive: (def: LevelDef) => void;
  onPublished: (info: RaceLevelInfo) => void;
  onAccount: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(loadDraft);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { account } = useAccount();
  const nameRef = useRef<HTMLInputElement>(null);
  const s = draft.settings;
  const theme = themeById(s.theme) ?? LEVEL_THEMES[0];
  const goals = useMemo(() => goalsFor(s), [s]);

  useEffect(() => saveDraft(draft), [draft]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy && document.activeElement?.tagName !== 'INPUT') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

  const set = (patch: Partial<UserLevelSettings>) => {
    setDraft((d) => ({ ...d, settings: { ...d.settings, ...patch } }));
    setError(null);
  };

  const publish = async () => {
    const name = cleanLevelName(draft.name);
    if (!name) {
      setError(`Give your level a name: ${NAME_MIN} to ${NAME_MAX} letters or digits.`);
      nameRef.current?.focus();
      return;
    }
    if (!account) return onAccount();
    setBusy(true);
    setError(null);
    try {
      const info = await api.createLevel({ name, settings: draft.settings, price: draft.price });
      rememberLevel(info);
      saveDraft(null);
      sound.play('upgrade');
      onPublished(info);
    } catch (e) {
      sound.play('denied');
      setError(e instanceof ApiFailure ? e.message : 'Something went wrong. Try again.');
      setBusy(false);
    }
  };

  return (
    <div className="overlay overlay-garage">
      <div className="garage editor">
        <header className="garage-head">
          <button className="btn btn-ghost btn-back" onClick={onClose} disabled={busy} aria-label="Back">
            <ChevronIcon dir="left" /> <span className="back-label">Back</span>
          </button>
          <h2>New level</h2>
          <button className="btn btn-small" onClick={() => (setDraft(freshDraft()), setError(null))} disabled={busy}>
            Start over
          </button>
        </header>

        <div className="editor-body">
          <section className="editor-preview">
            <div className="editor-canvas">
              <LevelPreview theme={theme} settings={s} />
              <span className="stage-tag editor-place">{theme.name}</span>
            </div>
            <p className="editor-feature">{featureOf(s)}</p>
            <div className="editor-goals" aria-label="Star goals">
              {goals.map((g, i) => (
                <span key={i}>
                  <FlagIcon size={14} /> {'★'.repeat(i + 1)} {g.toLocaleString()} m
                </span>
              ))}
            </div>
            <button className="btn btn-small editor-shuffle" onClick={() => set({ seed: randomSeed() })} disabled={busy}>
              New road shape
            </button>
          </section>

          <section className="editor-form">
            <label className="field">
              <span>Name</span>
              <input
                ref={nameRef}
                value={draft.name}
                onChange={(e) => (setDraft((d) => ({ ...d, name: e.target.value })), setError(null))}
                maxLength={NAME_MAX}
                placeholder="Road to the stars"
                disabled={busy}
              />
            </label>

            <div className="editor-group">
              <span className="editor-label">Place</span>
              <div className="editor-themes">
                {LEVEL_THEMES.map((t) => (
                  <button key={t.id} type="button" className={`editor-theme${t.id === s.theme ? ' on' : ''}`} onClick={() => set({ theme: t.id })} aria-pressed={t.id === s.theme}>
                    <span className="editor-swatch" style={{ background: `linear-gradient(${t.sky[0]}, ${t.sky[t.sky.length - 1]})` }} />
                    {t.name}
                  </button>
                ))}
              </div>
            </div>

            <Slider label="Hill height" value={s.hills} range={RANGES.hills} low="Low" high="Huge" show={times} onChange={(v) => set({ hills: v })} />
            <Slider label="Hill length" value={s.waves} range={RANGES.waves} low="Short and steep" high="Long and gentle" show={times} onChange={(v) => set({ waves: v })} />
            <Slider label="Bumps" value={s.bumps} range={RANGES.bumps} low="Smooth" high="Very bumpy" show={times} onChange={(v) => set({ bumps: v })} />
            <Slider
              label="Steady climb"
              value={s.climb}
              range={RANGES.climb}
              low="None"
              high="Steep"
              show={(v) => (v === 0 ? 'none' : `${(v * 100).toFixed(1)}%`)}
              onChange={(v) => set({ climb: v })}
            />

            <div className="editor-group">
              <span className="editor-label">Gravity</span>
              <Choice value={s.gravity} options={GRAVITIES.map((g) => [g.id, g.name] as const)} onChange={(gravity) => set({ gravity })} />
            </div>
            <div className="editor-group">
              <span className="editor-label">Speed bumps</span>
              <Choice
                value={s.speedBumps}
                options={SPEED_BUMP_OPTIONS.map((n) => [n, n === 0 ? 'None' : `Every ${n} m`] as const)}
                onChange={(speedBumps) => set({ speedBumps })}
              />
            </div>
            <div className="editor-group editor-toggles">
              <label className="editor-toggle">
                <input type="checkbox" checked={s.mud} onChange={(e) => set({ mud: e.target.checked })} /> Mud patches
              </label>
              <label className="editor-toggle">
                <input type="checkbox" checked={s.bridges} onChange={(e) => set({ bridges: e.target.checked })} /> Bridges
              </label>
            </div>

            <div className="editor-group">
              <span className="editor-label">
                Price to open <span className="muted">(you get half of every sale)</span>
              </span>
              <div className="editor-choice editor-prices" role="radiogroup">
                {LEVEL_PRICES.map((p) => (
                  <button key={p} type="button" role="radio" aria-checked={draft.price === p} className={draft.price === p ? 'on' : ''} onClick={() => setDraft((d) => ({ ...d, price: p }))}>
                    <CoinIcon size={13} /> {p.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {error && (
          <p className="form-error editor-error" role="alert">
            {error}
          </p>
        )}
        <footer className="garage-foot">
          <button className="btn" onClick={() => onTestDrive(draftLevel(draft))} disabled={busy}>
            <PlayIcon /> Test drive
          </button>
          <span className="foot-hint">Test drives earn no coins. Publish when the road feels right.</span>
          <button className="btn btn-primary btn-drive" onClick={() => void publish()} disabled={busy}>
            {account ? (
              <>
                <FlagIcon /> {busy ? 'Publishing…' : 'Publish'}
              </>
            ) : (
              <>
                <UserIcon /> Sign in to publish
              </>
            )}
          </button>
        </footer>
      </div>
    </div>
  );
}
