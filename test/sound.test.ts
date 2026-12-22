import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { sound } from '../src/game/audio/sound';

const RATE = 8000;

/** What the sound code uses of the browser's audio, noting which sounds it starts and stops, how loud and how high. */
class FakeAudio {
  static last: FakeAudio;
  state = 'running';
  currentTime = 0;
  sampleRate = RATE;
  destination = {};
  sources: Source[] = [];
  /** The recording as it's decoded: 3.2 s of noise that never repeats. */
  recording = this.createBuffer(2, RATE * 3.2);

  constructor() {
    FakeAudio.last = this;
    let seed = 1;
    this.recording.data.forEach((_, i, d) => (d[i] = ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1));
  }

  createBuffer(_channels: number, length: number, sampleRate = RATE) {
    const data = new Float32Array(length);
    return { data, length, sampleRate, duration: length / sampleRate, getChannelData: () => data, copyToChannel: (d: Float32Array) => data.set(d) };
  }

  decodeAudioData = vi.fn(async () => this.recording);
  createGain = () => ({ gain: new Param(), connect: (to: unknown) => to });
  createBiquadFilter = () => ({ frequency: new Param(), Q: new Param(), connect: (to: unknown) => to });
  createOscillator = () => ({ frequency: new Param(), connect: (to: unknown) => to, start: () => {} });
  createBufferSource = () => {
    const src = new Source();
    this.sources.push(src);
    return src;
  };
}

class Param {
  value = 0;
  setTargetAtTime = (value: number) => (this.value = value);
  cancelScheduledValues = () => {};
}

type Buffer = ReturnType<FakeAudio['createBuffer']>;

class Source {
  buffer!: Buffer;
  loop = false;
  loopStart = 0;
  loopEnd = 0;
  playbackRate = new Param();
  volume!: Param;
  start = vi.fn();
  stop = vi.fn();
  connect = (to: { gain: Param }) => ((this.volume = to.gain), to);
}

type Sound = typeof sound;

/** A sound engine after the first tap, and the parts of the take-off it has started so far. */
async function unlocked(answer: () => Promise<Response>) {
  vi.stubGlobal('window', { AudioContext: FakeAudio });
  const load = vi.fn(answer);
  vi.stubGlobal('fetch', load);
  const s: Sound = new (sound.constructor as new () => Sound)();
  s.unlock();
  await settle();
  const engine = FakeAudio.last.sources.length;
  return { s, load, audio: FakeAudio.last, started: () => FakeAudio.last.sources.slice(engine) };
}

const settle = () => new Promise((done) => setTimeout(done, 0));
const file = async () => new Response(new ArrayBuffer(8));

describe('the sound of a take-off', () => {
  let game: Awaited<ReturnType<typeof unlocked>>;
  beforeEach(async () => (game = await unlocked(file)));
  afterEach(() => vi.unstubAllGlobals());

  /** A burnout at the lights and a take-off, up to where the tyres grip. */
  const spin = () => {
    for (let i = 0; i < 70; i++) game.s.setTyres(true, false);
    for (let i = 0; i < 45; i++) game.s.setTyres(true, true);
  };

  it('screams once, for as long as the tyres spin', () => {
    game.s.setTyres(false);
    expect(game.started()).toHaveLength(0);
    spin();
    const [scream, ...more] = game.started();
    expect(more).toHaveLength(0);
    expect(scream.loop).toBe(true);
    expect(scream.volume.value).toBeGreaterThan(0.3);
    expect(scream.stop).not.toHaveBeenCalled();
  });

  it('is heard driving off once the tyres grip, to the end of the recording', () => {
    spin();
    for (let i = 0; i < 300; i++) game.s.setTyres(false, true);
    const [scream, away, ...more] = game.started();
    expect(more).toHaveLength(0);
    expect(scream.volume.value).toBe(0);
    expect(scream.stop).toHaveBeenCalledOnce();
    expect(away.buffer).toBe(game.audio.recording);
    expect(away.loop).toBe(false);
    expect(away.volume.value).toBeGreaterThan(0.3);
    expect(away.stop).not.toHaveBeenCalled();
    const [, from, secs] = away.start.mock.calls[0];
    expect(from + secs).toBeLessThanOrEqual(game.audio.recording.duration);
  });

  it('just goes quiet when the pedals are let go at the lights', () => {
    for (let i = 0; i < 30; i++) game.s.setTyres(true, false);
    game.s.setTyres(false, false);
    expect(game.started()).toHaveLength(1);
    expect(game.started()[0].volume.value).toBe(0);
    expect(game.started()[0].stop).toHaveBeenCalledOnce();
  });

  it('goes quiet when the run is paused or left, also while driving off', () => {
    spin();
    game.s.setTyres(false);
    expect(game.started().map((s) => s.volume.value)).toEqual([0]);
    spin();
    game.s.setTyres(false, true);
    game.s.setTyres(false);
    expect(game.started().map((s) => s.volume.value)).toEqual([0, 0, 0]);
    expect(game.started().map((s) => s.stop.mock.calls.length)).toEqual([1, 1, 1]);
  });

  it('repeats the scream without a seam', () => {
    spin();
    const [{ buffer, loopStart, loopEnd }] = game.started();
    expect(loopEnd).toBe(buffer.duration);
    // Where the first sample after the seam is in the recording: the last ones before the seam should be those before it.
    const whole = game.audio.recording.data;
    const inWhole = whole.indexOf(buffer.data[Math.round(loopStart * RATE)]);
    expect(inWhole).toBeGreaterThan(10);
    for (let i = 1; i <= 10; i++) expect(buffer.data[buffer.length - i]).toBeCloseTo(whole[inWhole - i], 1);
    // It gets there little by little, out of the scream itself.
    const blend = buffer.length - Math.round(0.08 * RATE);
    const start = whole.indexOf(buffer.data[0]);
    for (let i = 0; i < 5; i++) expect(buffer.data[blend + i]).toBeCloseTo(whole[start + blend + i], 1);
  });

  it('loads the recording once', () => {
    game.s.unlock();
    game.s.unlock();
    expect(game.load).toHaveBeenCalledOnce();
  });
});

describe('without a connection', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('takes off without the sound, and tries again with the next click', async () => {
    let online = false;
    const game = await unlocked(async () => (online ? file() : Promise.reject(new TypeError('Failed to fetch'))));
    game.s.setTyres(true);
    game.s.setTyres(false, true);
    expect(game.started()).toHaveLength(0);
    online = true;
    game.s.unlock();
    await settle();
    expect(game.load).toHaveBeenCalledTimes(2);
    game.s.setTyres(true);
    expect(game.started()).toHaveLength(1);
  });

  it('does the same when the server answers with an error page', async () => {
    const game = await unlocked(async () => new Response('Not found', { status: 404 }));
    expect(game.audio.decodeAudioData).not.toHaveBeenCalled();
    game.s.setTyres(true);
    expect(game.started()).toHaveLength(0);
  });
});
