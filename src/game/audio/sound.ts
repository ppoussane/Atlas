import { mulberry32 } from '../world/rng';

// All sounds are synthesised with the Web Audio API: no audio files, nothing
// to license. The engine is a looped "combustion pulse" buffer whose playback
// rate follows the RPM.

export type Sfx =
  | 'coin'
  | 'fuel'
  | 'repair'
  | 'thud'
  | 'crash'
  | 'bonus'
  | 'beep'
  | 'over'
  | 'start'
  | 'buy'
  | 'upgrade'
  | 'denied'
  | 'shiftUp'
  | 'shiftDown'
  | 'light'
  | 'go'
  | 'thunder'
  | 'near'
  | 'record'
  | 'firework';

/** How loud and how bright the engine sounds in each gear (index 0 = reverse/neutral). */
const GEAR_VOICE = [
  { gain: 1.0, bright: 1.0, q: 2.2 },
  { gain: 1.12, bright: 1.15, q: 3.2 },
  { gain: 1.05, bright: 1.05, q: 2.6 },
  { gain: 1.0, bright: 1.0, q: 2.0 },
  { gain: 0.94, bright: 0.92, q: 1.5 },
  { gain: 0.88, bright: 0.85, q: 1.1 },
];

const IDLE_RPM = 900;

function makeEngineBuffer(ctx: AudioContext): AudioBuffer {
  const sr = ctx.sampleRate;
  const fire = 30; // firing pulses per second at idle
  const cycles = 24;
  const len = Math.round((sr * cycles) / fire);
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const rand = mulberry32(9);
  for (let c = 0; c < cycles; c++) {
    const start = Math.round((c * len) / cycles);
    const end = Math.round(((c + 1) * len) / cycles);
    const amp = 0.75 + rand() * 0.35;
    for (let i = start; i < end; i++) {
      const t = (i - start) / sr;
      const env = Math.exp(-t * 42);
      const s = Math.sin(2 * Math.PI * 74 * t) * 0.55 + Math.sin(2 * Math.PI * 150 * t + 0.7) * 0.25 + (rand() * 2 - 1) * 0.3;
      d[i] = amp * env * s;
    }
  }
  let peak = 0;
  for (let i = 0; i < len; i++) {
    d[i] += Math.sin((2 * Math.PI * fire * i) / sr) * 0.18;
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < len; i++) d[i] = (d[i] / peak) * 0.9;
  return buf;
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rand = mulberry32(3);
  for (let i = 0; i < d.length; i++) d[i] = rand() * 2 - 1;
  return buf;
}

/**
 * Squealing tyres: tread blocks that stick and slip on the road. A few harsh tones close together, wavering and rasping,
 * over the rush of the rubber. It loops, so everything in it fits its length a whole number of times. At half the usual
 * sample rate and from a table of one wave, so that a phone makes it in a blink.
 */
function makeSquealBuffer(ctx: AudioContext): AudioBuffer {
  const sr = 24_000;
  const secs = 1.5;
  const len = sr * secs;
  const buf = ctx.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  const rand = mulberry32(21);
  const wave = Float32Array.from({ length: 1024 }, (_, i) => {
    const a = (2 * Math.PI * i) / 1024;
    return [1, 0.85, 0.5, 0.35, 0.2, 0.12].reduce((sum, level, k) => sum + level * Math.sin((k + 1) * a + k * 0.7), 0);
  });
  /** A wavering between -1 and 1 that goes up and down between `from` and `to` times a second, as a value every 48 samples. */
  const waver = (from: number, to: number): Float32Array => {
    const parts = [0, 1, 2].map(() => [Math.round((from + rand() * (to - from)) * secs), rand() * 2 * Math.PI]);
    return Float32Array.from({ length: len / 48 }, (_, i) => parts.reduce((sum, [n, at]) => sum + Math.sin((2 * Math.PI * n * i * 48) / len + at), 0) / 3);
  };
  for (const [freq, level] of [
    [780, 1],
    [828, 0.8],
    [1190, 0.45],
  ]) {
    const slow = waver(1.5, 5);
    const fast = waver(18, 38);
    const swell = waver(6, 15);
    let at = 0; // in waves
    for (let i = 0; i < len; i++) {
      const k = Math.floor(i / 48);
      at += (freq * (1 + 0.035 * slow[k] + 0.012 * fast[k])) / sr;
      d[i] += level * (0.75 + 0.25 * swell[k]) * wave[Math.floor(at * 1024) & 1023];
    }
  }
  let peak = 0;
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = rand() * 2 - 1;
    d[i] = Math.tanh(d[i] * 0.9) + (white - last) * 0.16;
    last = white;
    peak = Math.max(peak, Math.abs(d[i]));
  }
  for (let i = 0; i < len; i++) d[i] /= peak;
  return buf;
}

/** How loud tyres squeal at most. */
const SQUEAL = 0.16;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private engineSrc: AudioBufferSourceNode | null = null;
  private engineGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private whine: OscillatorNode | null = null;
  private whineGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private squealBuffer: AudioBuffer | null = null;
  private squeal: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
  private muted = false;
  private streak = 0;
  private lastCoin = 0;

  /** Browsers only allow audio after a user gesture, so call this from a click. */
  unlock(): void {
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(ctx.destination);
      this.noise = makeNoise(ctx);

      this.engineFilter = ctx.createBiquadFilter();
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 900;
      this.engineFilter.Q.value = 0.8;
      this.engineGain = ctx.createGain();
      this.engineGain.gain.value = 0;
      this.engineSrc = ctx.createBufferSource();
      this.engineSrc.buffer = makeEngineBuffer(ctx);
      this.engineSrc.loop = true;
      this.engineSrc.connect(this.engineFilter).connect(this.engineGain).connect(this.master);
      this.engineSrc.start();

      // Gearbox whine: its pitch follows the driveshaft, so it changes with every gear.
      this.whine = ctx.createOscillator();
      this.whine.type = 'triangle';
      this.whine.frequency.value = 200;
      const whineFilter = ctx.createBiquadFilter();
      whineFilter.type = 'bandpass';
      whineFilter.frequency.value = 900;
      whineFilter.Q.value = 0.7;
      this.whineGain = ctx.createGain();
      this.whineGain.gain.value = 0;
      this.whine.connect(whineFilter).connect(this.whineGain).connect(this.master);
      this.whine.start();
      // Made a little later but ahead of the first take-off, which would stutter while it's made.
      window.setTimeout(() => (this.squealBuffer ??= makeSquealBuffer(ctx)), 400);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.03);
  }

  /**
   * Called every frame. `on` = engine running and audible; `pitch` gives each car class its
   * own voice; `gear` (0 = reverse/neutral) changes the tone; `shifting` dips the engine
   * while the clutch is open.
   */
  setEngine(on: boolean, rpm: number, throttle: number, pitch = 1, gear = 0, shifting = false): void {
    const { ctx, engineSrc, engineFilter, engineGain, whine, whineGain } = this;
    if (!ctx || !engineSrc || !engineFilter || !engineGain) return;
    const t = ctx.currentTime;
    const voice = GEAR_VOICE[Math.max(0, Math.min(GEAR_VOICE.length - 1, gear))];
    engineSrc.playbackRate.setTargetAtTime(Math.max(0.6, rpm / IDLE_RPM) * pitch, t, 0.03);
    engineFilter.frequency.setTargetAtTime((450 + rpm * 0.42 + throttle * 1500) * voice.bright, t, 0.05);
    engineFilter.Q.setTargetAtTime(voice.q, t, 0.1);
    const level = (0.14 + throttle * 0.2) * voice.gain * (shifting ? 0.45 : 1);
    engineGain.gain.setTargetAtTime(on ? level : 0, t, on ? 0.04 : 0.15);
    if (whine && whineGain) {
      // Lower gears turn the gearbox faster for the same road speed; reverse whines loudest.
      const shaft = (rpm / 60) * (gear === 0 ? 9 : 14 / Math.max(1, gear) + 4);
      whine.frequency.setTargetAtTime(Math.max(60, shaft) * pitch, t, 0.05);
      const loud = gear === 0 ? 0.05 : 0.018 / Math.max(1, gear * 0.7);
      whineGain.gain.setTargetAtTime(on ? loud * (0.3 + throttle) : 0, t, 0.08);
    }
  }

  /** Rain on the car: 0 = dry, 1 = a downpour. */
  setRain(level: number): void {
    const { ctx, master, noise } = this;
    if (!ctx || !master || !noise) return;
    if (!this.rainGain) {
      if (level <= 0) return;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      src.loop = true;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 1100;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 7000;
      this.rainGain = ctx.createGain();
      this.rainGain.gain.value = 0;
      src.connect(hp).connect(lp).connect(this.rainGain).connect(master);
      src.start();
    }
    this.rainGain.gain.setTargetAtTime(Math.max(0, level) * 0.07, ctx.currentTime, 0.5);
  }

  /** Tyres spinning on the road (every frame): 0 = they grip, 1 = flat out. The faster they spin, the higher they squeal. */
  setSqueal(level: number): void {
    const { ctx, master } = this;
    if (!ctx || !master) return;
    const t = ctx.currentTime;
    if (level <= 0) {
      if (!this.squeal) return;
      this.squeal.gain.gain.setTargetAtTime(0, t, 0.06);
      this.squeal.src.stop(t + 0.4);
      this.squeal = null;
      return;
    }
    if (!this.squeal) {
      this.squealBuffer ??= makeSquealBuffer(ctx);
      const src = ctx.createBufferSource();
      src.buffer = this.squealBuffer;
      src.loop = true;
      src.playbackRate.value = 0.84;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(gain).connect(master);
      src.start();
      this.squeal = { src, gain };
    }
    this.squeal.src.playbackRate.setTargetAtTime(0.84 + 0.3 * level, t, 0.05);
    this.squeal.gain.gain.setTargetAtTime(SQUEAL * Math.min(1, level * 1.8), t, 0.03);
  }

  play(name: Sfx, intensity = 1): void {
    const ctx = this.ctx;
    if (!ctx || !this.master || this.muted) return;
    const now = ctx.currentTime;
    switch (name) {
      case 'coin': {
        const real = performance.now();
        this.streak = real - this.lastCoin < 400 ? Math.min(this.streak + 1, 10) : 0;
        this.lastCoin = real;
        const base = 900 * Math.pow(2, (this.streak * 2) / 12);
        this.tone(base, now, 0.06, 'triangle', 0.18);
        this.tone(base * 1.5, now + 0.045, 0.12, 'triangle', 0.16);
        break;
      }
      case 'fuel':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, now + i * 0.06, 0.14, 'sine', 0.22));
        break;
      case 'repair':
        // A few ratchet clicks, then a bright two-note chime.
        for (let i = 0; i < 4; i++) this.burst(now + i * 0.055, 0.025, 'highpass', 2600, 0.3);
        this.tone(784, now + 0.24, 0.12, 'triangle', 0.2);
        this.tone(1175, now + 0.32, 0.22, 'triangle', 0.18);
        break;
      case 'buy':
        [880, 1320, 1760].forEach((f, i) => this.tone(f, now + i * 0.06, 0.16, 'triangle', 0.18));
        this.burst(now, 0.12, 'highpass', 5000, 0.12);
        break;
      case 'upgrade':
        [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone(f, now + i * 0.045, 0.12, 'square', 0.05));
        break;
      case 'denied':
        this.tone(170, now, 0.16, 'square', 0.08, 120);
        break;
      case 'shiftUp':
      case 'shiftDown':
        // A mechanical clunk and click; upshifts also let out a little "pssh".
        this.burst(now, 0.07, 'lowpass', 360, 0.5);
        this.burst(now + 0.012, 0.025, 'highpass', 3200, 0.22);
        if (name === 'shiftUp') this.burst(now + 0.03, 0.22, 'bandpass', 1900, 0.06);
        break;
      case 'light':
        this.tone(520, now, 0.18, 'square', 0.08);
        break;
      case 'go':
        this.tone(1040, now, 0.5, 'square', 0.09);
        break;
      case 'bonus':
        [660, 880, 1175, 1320].forEach((f, i) => this.tone(f, now + i * 0.07, 0.12, 'square', 0.06));
        break;
      case 'start':
        this.tone(440, now, 0.12, 'square', 0.07);
        this.tone(660, now + 0.14, 0.2, 'square', 0.07);
        break;
      case 'beep':
        this.tone(920, now, 0.08, 'square', 0.06);
        break;
      case 'thud':
        this.burst(now, 0.2, 'lowpass', 170, 0.55 * intensity);
        this.tone(75, now, 0.18, 'sine', 0.35 * intensity, 38);
        break;
      case 'crash':
        this.burst(now, 0.35, 'bandpass', 900, 0.45 * intensity);
        this.burst(now, 0.28, 'lowpass', 220, 0.6 * intensity);
        this.tone(120, now, 0.25, 'sawtooth', 0.12 * intensity, 50);
        break;
      case 'over':
        this.tone(520, now, 0.7, 'triangle', 0.2, 130);
        break;
      case 'near':
        // Something's coming up: two quick notes, then a higher one that stays.
        [659, 784].forEach((f, i) => this.tone(f, now + i * 0.1, 0.09, 'square', 0.06));
        this.tone(1046, now + 0.2, 0.32, 'square', 0.06);
        break;
      case 'record':
        // A little fanfare: da-da-da-daaa, with a chord under the last note.
        [523, 659, 784].forEach((f, i) => this.tone(f, now + i * 0.11, 0.1, 'square', 0.07));
        [1046, 784, 659].forEach((f) => this.tone(f, now + 0.34, 0.75, 'triangle', 0.12));
        this.tone(1318, now + 0.34, 0.55, 'square', 0.035);
        break;
      case 'firework':
        // A rising whistle, a bang, then crackles.
        this.tone(700, now, 0.32, 'sine', 0.04, 1900);
        this.burst(now + 0.33, 0.32, 'lowpass', 420, 0.45 * intensity);
        for (let i = 0; i < 7; i++) this.burst(now + 0.42 + i * 0.045 + ((i * 37) % 11) * 0.003, 0.02, 'highpass', 4200, 0.12 * intensity);
        break;
      case 'thunder':
        // A crack, then a long low rumble.
        this.burst(now + 0.15, 0.25, 'bandpass', 1400, 0.25);
        this.burst(now + 0.2, 1.8, 'lowpass', 140, 0.7);
        this.burst(now + 0.5, 1.4, 'lowpass', 90, 0.5);
        break;
    }
  }

  private tone(freq: number, at: number, dur: number, type: OscillatorType, gain: number, endFreq?: number): void {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, at);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, at + dur);
    g.gain.setValueAtTime(0.0001, at);
    g.gain.exponentialRampToValueAtTime(gain, at + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    osc.connect(g).connect(this.master!);
    osc.start(at);
    osc.stop(at + dur + 0.02);
  }

  private burst(at: number, dur: number, type: BiquadFilterType, freq: number, gain: number): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.0001, gain), at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(at);
    src.stop(at + dur + 0.02);
  }

  pause(): void {
    if (this.ctx && this.ctx.state === 'running') void this.ctx.suspend();
  }

  resume(): void {
    if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
  }
}

export const sound = new SoundEngine();
