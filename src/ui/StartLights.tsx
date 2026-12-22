import { memo, useEffect, useState } from 'react';
import { bus, type Lights } from '../bus';
import { t } from '../i18n';

// Remember the latest state even while the HUD isn't mounted yet, so the
// lights show correctly from the very first frame of a run.
let last: Lights = { lit: 0, green: false, show: false };
bus.on('game:lights', (l) => {
  last = l;
});

/** What the lights say: at the second one, the pedals for a take-off (game/takeoff.ts). */
function message({ lit, green, takeOff }: Lights): string {
  if (green) return takeOff ? t('TAKE-OFF!') : t('GO!');
  if (lit === 2) return t('REAR + GAS!');
  return lit > 0 ? t('Get ready…') : '';
}

/** The three start lights: they turn red one by one, then all go green. */
export const StartLights = memo(function StartLights() {
  const [state, setState] = useState<Lights>(last);
  useEffect(() => bus.on('game:lights', setState), []);
  if (!state.show) return null;
  return (
    <div className={`start-lights ${state.green ? 'go' : ''} ${state.takeOff ? 'take-off' : ''}`} aria-live="polite">
      <div className="lights-box">
        {[0, 1, 2].map((i) => (
          <span key={i} className={`lamp ${state.green ? 'green' : i < state.lit ? 'red' : ''}`} />
        ))}
      </div>
      <div className="lights-text">{message(state)}</div>
    </div>
  );
});
