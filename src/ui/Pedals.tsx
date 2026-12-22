import { useEffect, useState } from 'react';
import { bus } from '../bus';
import { t } from '../i18n';
import { tx } from '../i18n/react';
import { PedalArt } from './icons';

/** The left pedal slows the car down first, then drives it backwards. */
const LABEL = { gas: t('GAS'), brake: t('REAR') } as const;

function Pedal({ kind }: { kind: 'gas' | 'brake' }) {
  const [down, setDown] = useState(false);
  const set = (v: boolean) => {
    setDown(v);
    bus.emit('ui:input', { [kind]: v });
  };
  return (
    <button
      className={`pedal pedal-${kind} ${down ? 'down' : ''}`}
      aria-label={kind === 'gas' ? t('Gas') : t('Rear: slow down, then go backwards')}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        set(true);
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      <PedalArt kind={kind} />
      <span className="pedal-label">{LABEL[kind]}</span>
    </button>
  );
}

/** On-screen pedals for touch screens (hidden on desktop by CSS). At the second start light they ask to be pressed. */
export function Pedals() {
  const [cue, setCue] = useState(false);
  useEffect(() => () => bus.emit('ui:input', { gas: false, brake: false }), []);
  useEffect(() => bus.on('game:lights', (l) => setCue(l.lit === 2)), []);
  return (
    <div className={`pedals ${cue ? 'cue' : ''}`}>
      <Pedal kind="brake" />
      <Pedal kind="gas" />
    </div>
  );
}

let hintShown = false;

/** Keyboard reminder shown briefly on desktop, once per session. */
export function KeyHint() {
  const [show, setShow] = useState(!hintShown);
  useEffect(() => {
    hintShown = true;
    const timer = window.setTimeout(() => setShow(false), 6000);
    return () => window.clearTimeout(timer);
  }, []);
  if (!show) return null;
  return (
    <div className="key-hint">
      {tx('{left} rear {dot} {right} gas {dot} tilt in the air with the same keys {dot} {esc} pause', {
        left: <kbd>←</kbd>,
        right: <kbd>→</kbd>,
        esc: <kbd>Esc</kbd>,
        dot: <span className="dot">·</span>,
      })}
    </div>
  );
}
