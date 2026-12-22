import { memo, useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { digits, t } from '../i18n';
import { telemetry } from '../telemetry';

// The instruments under the road. Cars get a retro cluster: tachometer, gear shifter and speedometer.
// Motorcycles get a handlebar screen instead (an LCD on the trail bikes, a colour TFT on the race bikes): a rev
// bar, the sequential gearbox's gear (1 N 2 3 4 5 6), a shift light and the speed.
// Everything moves in an animation loop that writes to the page directly (no React re-renders). The moving parts are
// drawn on layers of their own (see "layers" in styles.css): turning a needle draws nothing anew.

/** What the instruments are drawn for; when the vehicle changes, they are drawn again. */
interface Setup {
  cluster: typeof telemetry.cluster;
  tach: number;
  speed: number;
  gears: number;
  redline: number;
}

const readSetup = (): Setup => ({
  cluster: telemetry.cluster,
  tach: telemetry.tachMax,
  speed: telemetry.speedMax,
  gears: telemetry.gears,
  redline: telemetry.redline,
});

const isCurrent = (s: Setup): boolean =>
  s.cluster === telemetry.cluster &&
  s.tach === telemetry.tachMax &&
  s.speed === telemetry.speedMax &&
  s.gears === telemetry.gears &&
  s.redline === telemetry.redline;

interface ClusterProps {
  setup: Setup;
  /** The vehicle changed: draw the instruments again. */
  onStale: () => void;
}

export const Dashboard = memo(function Dashboard() {
  const [setup, setSetup] = useState(readSetup);
  const refresh = useCallback(() => setSetup(readSetup()), []);
  const key = `${setup.cluster}-${setup.tach}-${setup.speed}-${setup.gears}-${setup.redline}`;
  return setup.cluster === 'car' ? (
    <CarCluster key={key} setup={setup} onStale={refresh} />
  ) : (
    <BikeCluster key={key} setup={setup} onStale={refresh} />
  );
});

// ------------------------------------------------------------------ car

const START = 135; // degrees, clockwise from +x (screen coordinates)
const SWEEP = 270;
const angleFor = (v: number, max: number) => START + SWEEP * Math.min(1, Math.max(0, v / max));

function polar(r: number, deg: number): [number, number] {
  const a = (deg * Math.PI) / 180;
  return [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
}

function arcPath(r: number, from: number, to: number): string {
  const [x0, y0] = polar(r, from);
  const [x1, y1] = polar(r, to);
  return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
}

interface DialProps {
  max: number;
  major: number;
  minor: number;
  label: string;
  needleRef: RefObject<SVGSVGElement | null>;
  redRef?: RefObject<SVGPathElement | null>;
  children?: ReactNode;
}

function Dial({ max, major, minor, label, needleRef, redRef, children }: DialProps) {
  const id = useId().replace(/:/g, '');
  const ticks = [];
  for (let v = 0; v <= max + 1e-6; v += minor) {
    const isMajor = Math.abs(v / major - Math.round(v / major)) < 1e-6;
    const a = angleFor(v, max);
    const [x0, y0] = polar(80, a);
    const [x1, y1] = polar(isMajor ? 67 : 73, a);
    ticks.push(<line key={`t${v}`} x1={x0} y1={y0} x2={x1} y2={y1} className={isMajor ? 'tick major' : 'tick'} />);
    if (isMajor) {
      const [tx, ty] = polar(55, a);
      ticks.push(
        <text key={`l${v}`} x={tx} y={ty} className="dial-num">
          {digits(String(Math.round(v)))}
        </text>,
      );
    }
  }
  return (
    <div className="dial" aria-hidden="true">
      <svg viewBox="0 0 200 200">
        <defs>
          <linearGradient id={`bezel${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#f4f6f8" />
            <stop offset="0.45" stopColor="#8d949e" />
            <stop offset="0.55" stopColor="#5d636c" />
            <stop offset="1" stopColor="#e3e7ec" />
          </linearGradient>
          <radialGradient id={`face${id}`} cx="0.5" cy="0.42" r="0.6">
            <stop offset="0" stopColor="#2c3038" />
            <stop offset="1" stopColor="#0f1115" />
          </radialGradient>
        </defs>
        <circle cx="100" cy="100" r="98" fill={`url(#bezel${id})`} />
        <circle cx="100" cy="100" r="89" fill={`url(#face${id})`} />
        {redRef && <path ref={redRef} className="dial-red" d="" />}
        {ticks}
        <text x="100" y="146" className="dial-label">
          {label}
        </text>
        {children}
        <ellipse cx="100" cy="58" rx="62" ry="30" fill="rgba(255,255,255,0.05)" />
      </svg>
      {/* The needle and its cap, around the dial's middle (100, 100). */}
      <svg ref={needleRef} className="dial-needle" viewBox="88 88 90 24" style={{ transform: `rotate(${START}deg)` }}>
        <polygon points="96,100 100,95.5 176,99 176,101 100,104.5" className="needle" />
        <circle cx="100" cy="100" r="11" className="cap" />
        <circle cx="100" cy="100" r="5" fill="rgba(255,255,255,0.18)" />
      </svg>
    </div>
  );
}

const SLOTS: Record<string, [number, number]> = {
  '1': [30, 30],
  '2': [30, 90],
  '3': [60, 30],
  '4': [60, 90],
  '5': [90, 30],
  R: [90, 90],
  N: [60, 60],
};

/** The shifter knob's place at a gear: the knob is 24 wide on a plate of 120, and starts out in the middle. */
function knobAt(gear: string): string {
  const [x, y] = SLOTS[gear] ?? SLOTS.N;
  return `translate(${((x - 60) / 24) * 100}%, ${((y - 60) / 24) * 100}%)`;
}

function CarCluster({ setup, onStale }: ClusterProps) {
  const tachNeedle = useRef<SVGSVGElement>(null);
  const speedNeedle = useRef<SVGSVGElement>(null);
  const redZone = useRef<SVGPathElement>(null);
  const speedDigits = useRef<SVGTextElement>(null);
  const knob = useRef<SVGSVGElement>(null);
  const gearText = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const { tach: tachMax, speed: speedMax } = setup;
    redZone.current?.setAttribute('d', arcPath(80, angleFor(setup.redline / 1000, tachMax), angleFor(tachMax, tachMax)));
    let raf = 0;
    let rpm = 0;
    let speed = 0;
    let shown = 0;
    let gear = '';
    let shifting = false;
    const tick = () => {
      if (!isCurrent(setup)) {
        onStale();
        return;
      }
      rpm += (telemetry.rpm - rpm) * 0.3;
      speed += (telemetry.speedKmh - speed) * 0.3;
      // A touch of needle shake at high revs, like an old gauge.
      const wobble = rpm > 1000 ? Math.sin(performance.now() / 23) * 0.6 : 0;
      if (tachNeedle.current) tachNeedle.current.style.transform = `rotate(${(angleFor(rpm / 1000, tachMax) + wobble).toFixed(2)}deg)`;
      if (speedNeedle.current) speedNeedle.current.style.transform = `rotate(${angleFor(speed, speedMax).toFixed(2)}deg)`;
      if (Math.round(speed) !== shown && speedDigits.current) {
        shown = Math.round(speed);
        speedDigits.current.textContent = digits(String(shown).padStart(3, '0'));
      }
      if (telemetry.gear !== gear) {
        gear = telemetry.gear;
        if (knob.current) knob.current.style.transform = knobAt(gear);
        if (gearText.current) {
          gearText.current.textContent = digits(gear);
          gearText.current.dataset.gear = gear;
        }
      }
      if (telemetry.shifting !== shifting && gearText.current) {
        shifting = telemetry.shifting;
        gearText.current.classList.toggle('shifting', shifting);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [setup, onStale]);

  return (
    <div className="dashboard">
      <Dial
        max={setup.tach}
        major={setup.tach > 8 ? 2 : 1}
        minor={setup.tach > 8 ? 1 : 0.5}
        label={t('RPM ×1000')}
        needleRef={tachNeedle}
        redRef={redZone}
      />

      <div className="shifter">
        <div className="shifter-box" aria-hidden="true">
          <svg viewBox="0 0 120 120">
            <rect x="4" y="4" width="112" height="112" rx="18" className="shifter-plate" />
            <path d="M30 30 V90 M60 30 V90 M90 30 V90 M30 60 H90" className="shifter-gate" />
            {(['1', '2', '3', '4', '5', 'R'] as const).map((g) => {
              const [x, y] = SLOTS[g];
              return (
                <text key={g} x={x} y={y < 60 ? y - 14 : y + 18} className={`shifter-num ${g === 'R' ? 'rev' : ''}`}>
                  {digits(g)}
                </text>
              );
            })}
          </svg>
          <svg ref={knob} className="shifter-knob" viewBox="-12 -12 24 24" style={{ transform: knobAt('N') }}>
            <defs>
              <radialGradient id="knobGrad" cx="0.35" cy="0.3" r="0.8">
                <stop offset="0" stopColor="#6b717c" />
                <stop offset="0.6" stopColor="#1d2026" />
                <stop offset="1" stopColor="#0b0c0f" />
              </radialGradient>
            </defs>
            <circle r="11" fill="url(#knobGrad)" />
            <circle cx="-3.5" cy="-3.5" r="3" fill="rgba(255,255,255,0.35)" />
          </svg>
        </div>
        <div ref={gearText} className="gear-readout" data-gear="N">
          N
        </div>
      </div>

      <Dial max={setup.speed} major={20} minor={10} label={t('km/h')} needleRef={speedNeedle}>
        <rect x="76" y="116" width="48" height="19" rx="3" className="odo" />
        <text ref={speedDigits} x="100" y="126" className="odo-digits">
          {digits('000')}
        </text>
      </Dial>
    </div>
  );
}

// ------------------------------------------------------------- motorcycle

const BAR_N = 30;
const BAR_X0 = 26;
const BAR_X1 = 374;

function BikeCluster({ setup, onStale }: ClusterProps) {
  const id = useId().replace(/:/g, '');
  const race = setup.cluster === 'race';
  const segs = useRef<(SVGRectElement | null)[]>([]);
  const seq = useRef<(SVGTextElement | null)[]>([]);
  const gearGroup = useRef<SVGGElement>(null);
  const gearDigit = useRef<SVGTextElement>(null);
  const speedDigits = useRef<SVGTextElement>(null);
  // A motorcycle's gearbox is sequential: neutral sits between 1st and 2nd.
  const order = useMemo(() => ['1', 'N', ...Array.from({ length: setup.gears - 1 }, (_, i) => String(i + 2))], [setup.gears]);
  const shiftAt = setup.redline * 0.92;

  // The rev bar: segments that light up from the left. The race bikes' bar grows taller towards the redline.
  const pitch = (BAR_X1 - BAR_X0) / BAR_N;
  const bottom = race ? 64 : 56;
  const span = BAR_X1 - BAR_X0;
  const segments = Array.from({ length: BAR_N }, (_, i) => {
    const rpm = ((i + 0.5) / BAR_N) * setup.tach * 1000;
    const zone = rpm >= setup.redline ? 'red' : rpm >= shiftAt - 1200 ? 'amber' : 'low';
    const h = race ? 10 + 30 * Math.pow(i / (BAR_N - 1), 1.35) : 20;
    return (
      <rect
        key={i}
        ref={(el) => {
          segs.current[i] = el;
        }}
        className={`seg seg-${zone}`}
        x={BAR_X0 + i * pitch + 1.2}
        y={bottom - h}
        width={pitch - 2.4}
        height={h}
        rx={race ? 1.5 : 0.6}
      />
    );
  });
  const step = setup.tach > 8 ? 2 : 1;
  const numbers = [];
  for (let v = 0; v <= setup.tach; v += step) {
    numbers.push(
      <text key={v} className="rev-num" x={BAR_X0 + (v / setup.tach) * span} y={bottom + 14}>
        {digits(String(v))}
      </text>,
    );
  }
  const redX = BAR_X0 + Math.min(1, setup.redline / 1000 / setup.tach) * span;

  useEffect(() => {
    let raf = 0;
    let rpm = 0;
    let speed = 0;
    let lit = 0;
    let shown = 0;
    let gear = '';
    let shifting = false;
    let flash = false;
    const tick = () => {
      if (!isCurrent(setup)) {
        onStale();
        return;
      }
      rpm += (telemetry.rpm - rpm) * 0.35;
      speed += (telemetry.speedKmh - speed) * 0.3;
      const n = Math.round(Math.min(1, Math.max(0, rpm / 1000 / setup.tach)) * BAR_N);
      if (n !== lit) {
        for (let i = Math.min(n, lit); i < Math.max(n, lit); i++) segs.current[i]?.classList.toggle('on', i < n);
        lit = n;
      }
      if (Math.round(speed) !== shown && speedDigits.current) {
        shown = Math.round(speed);
        speedDigits.current.textContent = digits(String(shown));
      }
      if (telemetry.gear !== gear) {
        gear = telemetry.gear;
        if (gearDigit.current) gearDigit.current.textContent = digits(gear);
        gearGroup.current?.setAttribute('data-gear', gear);
        order.forEach((g, i) => seq.current[i]?.classList.toggle('on', g === gear));
      }
      if (telemetry.shifting !== shifting) {
        shifting = telemetry.shifting;
        gearGroup.current?.classList.toggle('shifting', shifting);
      }
      // Shift light: the gear flashes just before the gearbox goes up a gear.
      const up = Number(gear);
      const f = rpm >= shiftAt && up >= 1 && up < setup.gears && Math.floor(performance.now() / 75) % 2 === 0;
      if (f !== flash) {
        flash = f;
        gearGroup.current?.classList.toggle('flash', f);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [setup, onStale, order, shiftAt]);

  return (
    <div className="dashboard">
      <svg className={`bike-dash ${race ? 'race' : 'trail'}`} viewBox="1.5 1.5 397 169" aria-hidden="true">
        <defs>
          <linearGradient id={`screen${id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={race ? '#18202b' : '#bdcab1'} />
            <stop offset="1" stopColor={race ? '#06080b' : '#95a48a'} />
          </linearGradient>
        </defs>
        <rect className="housing" x="3" y="3" width="394" height="166" rx="30" />
        <rect x="13" y="12" width="374" height="148" rx="22" fill={`url(#screen${id})`} />
        {!race && <path className="red-mark" d={`M ${redX} ${bottom - 27} H ${BAR_X1 - 1} V ${bottom - 23}`} />}
        {segments}
        {numbers}
        <text className="dash-label" x="30" y="99">
          {t('GEAR')}
        </text>
        {order.map((g, i) => (
          <text
            key={g}
            ref={(el) => {
              seq.current[i] = el;
            }}
            className={`seq ${g === 'N' ? 'seq-n' : ''}`}
            x={36 + i * 17}
            y="121"
          >
            {digits(g)}
          </text>
        ))}
        <text className="dash-label" x="30" y="148">
          {t('RPM ×1000')}
        </text>
        <text ref={speedDigits} className="speed" x="370" y="113">
          {digits('0')}
        </text>
        <text className="dash-label unit" x="370" y="146">
          {t('km/h')}
        </text>
        {/* Last: it grows for a moment as the gear changes, on a layer of its own with nothing drawn above it. */}
        <g ref={gearGroup} className="gear" data-gear="N">
          <rect className="gear-box" x="160" y="84" width="80" height="68" rx="12" />
          <text ref={gearDigit} className="gear-digit" x="200" y="119">
            N
          </text>
        </g>
      </svg>
    </div>
  );
}
