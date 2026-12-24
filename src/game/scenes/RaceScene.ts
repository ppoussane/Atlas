import Phaser from 'phaser';
import { Box, Vec2, World, type Contact, type ContactImpulse } from 'planck';
import { bus, type Celebration, type EndReason, type RunResult, type Toast } from '../../bus';
import { PHYSICS_STEP, PPM, VIEW_MIN_H, VIEW_MIN_W } from '../../config';
import { num, t } from '../../i18n';
import { bankRun, carryRunOn, closeRun, levelsFor, loadSave, randomKey, type SaveData } from '../../storage';
import { telemetry } from '../../telemetry';
import { takeWelcomeBonus } from '../../welcome';
import { sound } from '../audio/sound';
import { Backdrop } from '../art/backdrop';
import { makePropTextures } from '../art/props';
import { Snowfall } from '../art/snowfall';
import { makeWorldTextures, snowify } from '../art/textures';
import type { Theme } from '../art/theme';
import { Weather } from '../art/weather';
import { Car } from '../car/Car';
import { continuePrice, restartSpot } from '../continues';
import { getCar, type CarClass, type VehicleBody } from '../car/carData';
import { paintedBody } from '../car/paints';
import { applyUpgrades } from '../car/upgrades';
import { groundPart, wrapAngle } from '../car/Vehicle';
import { challengeDriveLevel, getLevel, starsFor, testDriveLevel, trialDriveLevel, type LevelDef } from '../levels';
import { fetchLeader, isMine, type Leader } from '../../net/leader';
import { runOnServer } from '../../net/runs';
import { pictureDetail, timePicture } from '../quality';
import { RECORD_NEAR, recordAhead, type RecordAhead, type RecordKind, type RecordMark } from '../records';
import { TakeOff } from '../takeoff';
import { ChunkManager, type LiveCoin, type LivePickup } from '../world/chunks';
import { snowCoverAt, snowGripAt } from '../world/snow';
import { STAGES, Track } from '../world/track';

type Mode = 'ready' | 'countdown' | 'playing' | 'paused' | 'over';

const START_X = 2;
const HUD_INTERVAL = 1 / 12;
/** Start lights: each lamp turns red at these times (s), then all go green. */
const LIGHT_TIMES = [0.45, 1.1, 1.75];
const GREEN_TIME = 2.4;
const GATE_X = 6;
/** Grip on mud compared with clean road, for vehicles that don't say (CarClass.mudGrip). */
const MUD_GRIP = 0.55;
/**
 * A landing that bangs a car's bump stops (rig.ts) into the road faster than STOP_HIT (m/s) damages it, by STOP_DAMAGE
 * a m/s over that (times its bodyHitScale). Before there were stops, the wheels rose into the body and the body hit the
 * road instead: with these, landings cost about what they did then, a little less for low cars and a little more for
 * tall ones.
 */
const STOP_HIT = 8.5;
const STOP_DAMAGE = 8;

function freshRun(cls: CarClass) {
  return {
    coins: 0,
    bonus: 0,
    fuel: cls.fuelCapacity,
    health: cls.health,
    lowHealthWarned: false,
    maxX: START_X,
    airTime: 0,
    airSpin: 0,
    lastAngle: 0,
    flips: 0,
    bestAir: 0,
    flipTimer: 0,
    fallTimer: 0,
    stallTimer: 0,
    noProgress: 0,
    lowFuelWarned: false,
    beepTimer: 0,
    recordToasted: false,
    /** The records whose last kilometre the player has been told about. */
    nearToasted: [] as RecordKind[],
    /** Passed the leaderboard's record (someone else's) in this run. */
    leaderPassed: false,
    /** Passed the distance of the challenge this run is for. */
    rivalPassed: false,
    /** The road's stage of difficulty reached so far (index into STAGES). */
    stage: 0,
    overTimer: -1,
    result: null as RunResult | null,
    /** Coins and stunt bonus of this run in the bank already: an earlier end of it that was carried on put them there. */
    banked: 0,
    /** The welcome bonus the run got (welcome.ts). */
    welcome: 0,
    /** The player's best on the level before this run, read when it first ended (-1: it hasn't). */
    bestBefore: -1,
    /** Times the run was carried on after it ended, and the coins that cost. */
    continues: 0,
    spent: 0,
    /** While the run is over but can go on: the coins that takes (0 when it can't). */
    price: 0,
  };
}

export class RaceScene extends Phaser.Scene {
  private mode: Mode = 'ready';
  private resumeMode: Mode = 'playing';
  private level: LevelDef = getLevel('');
  private theme: Theme = this.level.theme;
  private lamps: Phaser.GameObjects.Image[] = [];
  private countdown = 0;
  private lightsShown = -1;
  private world!: World;
  private track!: Track;
  private chunks!: ChunkManager;
  private car!: Car;
  private backdrop!: Backdrop;
  private weather: Weather | null = null;
  private snowfall: Snowfall | null = null;
  private skyCam: Phaser.Cameras.Scene2D.Camera | null = null;
  private bgCam!: Phaser.Cameras.Scene2D.Camera;
  private cam!: Phaser.Cameras.Scene2D.Camera;
  private fxBack!: Phaser.GameObjects.Layer;
  private fxFront!: Phaser.GameObjects.Layer;
  private dust!: Phaser.GameObjects.Particles.ParticleEmitter;
  private smoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private tyreSmoke!: Phaser.GameObjects.Particles.ParticleEmitter;
  private mud!: Phaser.GameObjects.Particles.ParticleEmitter;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private twinkles!: Phaser.GameObjects.Particles.ParticleEmitter;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;

  private save: SaveData = loadSave();
  /** Driving a level from the editor: nothing is saved or counted. */
  private testDrive = false;
  /** The free run on a level from a shared link (setTrialDrive). */
  private trial = false;
  /** A run for a challenge: its id, and whose distance is the one to beat. */
  private rival: { id: number; username: string; distance: number; endsAt: number } | null = null;
  /** The level's leaderboard record, once the server has said (see net/leader.ts), when it's somebody else's. */
  private leader: Leader | null = null;
  /** Bumped on every (re)start, so a late answer about the leader doesn't reach the next run. */
  private runToken = 0;
  /** This run's claim key (RaceRunClaim), and when its start lights began (performance.now()). */
  private runKey = '';
  private runStartedAt = 0;
  private fireworks: Phaser.GameObjects.Particles.ParticleEmitter[] = [];
  private body: VehicleBody = getCar(this.save.selected).body;
  private cls: CarClass = getCar(this.save.selected).cls;
  private run = freshRun(this.cls);
  private touch = { gas: false, brake: false };
  /** The trick of the start lights: both pedals, spinning wheels and off. */
  private takeOff = new TakeOff();
  /** Carried on after the run ended: the car waits on its brakes until the player drives (or brakes). */
  private hold = false;
  private impact = { body: 0, cabin: 0, wheel: 0, stop: 0, x: 0, y: 0 };
  private hitCooldown = 0;
  private landCooldown = 0;
  private fxAcc = { rear: 0, front: 0, smoke: 0, tyres: 0 };
  private texScale = 1;
  private baseZoom = 1;
  /** The canvas the scene is laid out for. */
  private size = { W: 0, H: 0 };
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private startCamY = 0;
  private acc = 0;
  private hudTimer = 0;
  private timeScale = 1;
  private toastId = 0;
  private offs: (() => void)[] = [];
  /** Set from asking for a new start line until it's there (startOver). */
  private upcoming: { autostart: boolean } | null = null;

  constructor() {
    super('race');
  }

  create(data: { autostart?: boolean }): void {
    // Phaser reuses this object on restart, so reset all state here.
    this.upcoming = null;
    this.mode = 'ready';
    this.save = loadSave();
    const test = testDriveLevel();
    const trial = test ? null : trialDriveLevel();
    const challenge = test || trial ? null : challengeDriveLevel();
    this.testDrive = test !== null;
    this.trial = trial !== null;
    this.rival = challenge ? { id: challenge.challengeId, username: challenge.rival, distance: challenge.target, endsAt: challenge.endsAt } : null;
    this.level = test ?? trial ?? challenge?.def ?? getLevel(this.save.level);
    this.leader = null;
    const token = ++this.runToken;
    this.theme = this.level.theme;
    this.countdown = 0;
    this.lightsShown = -1;
    const model = getCar(this.save.selected);
    this.body = paintedBody(model.body, this.save.paints[model.cls.id]);
    this.cls = applyUpgrades(model.cls, levelsFor(this.save, model.cls.id));
    this.run = freshRun(this.cls);
    this.touch = { gas: false, brake: false };
    this.takeOff = new TakeOff();
    this.hold = false;
    this.impact = { body: 0, cabin: 0, wheel: 0, stop: 0, x: 0, y: 0 };
    this.hitCooldown = 0;
    this.landCooldown = 0;
    this.fxAcc = { rear: 0, front: 0, smoke: 0, tyres: 0 };
    this.acc = 0;
    this.hudTimer = 0;
    this.timeScale = 1;
    this.offs = [];
    this.fireworks = []; // the old ones went with the last run's scene

    const W = this.scale.width;
    const H = this.scale.height;
    this.size = { W, H };
    this.baseZoom = this.fitZoom(W, H);
    this.texScale = Phaser.Math.Clamp(Math.ceil(this.baseZoom * 4) / 4, 1, 2.5);
    if (this.registry.get('texScale') !== this.texScale) {
      makeWorldTextures(this, this.texScale);
      makePropTextures(this, this.texScale);
      this.registry.set('texScale', this.texScale);
    }
    // Snow-capped copies of the scenery, for levels that climb into the snow.
    if (this.theme.snow) for (const kind of Object.keys(this.theme.props)) snowify(this, kind, 0.16, this.texScale);

    // Two cameras: an unzoomed one for the sky and mountains, and the world camera on top.
    for (const c of [...this.cameras.cameras]) if (c !== this.cameras.main) this.cameras.remove(c);
    this.bgCam = this.cameras.main;
    this.bgCam.setBackgroundColor(this.theme.sky[this.theme.sky.length - 1]);
    this.cam = this.cameras.add(0, 0, W, H, false, 'world');

    const bg = this.add.layer();
    const props = this.add.layer();
    const ground = this.add.layer();
    const items = this.add.layer();
    this.fxBack = this.add.layer();
    const carLayer = this.add.layer();
    const front = this.add.layer(); // trees on the near side of the road
    this.fxFront = this.add.layer();
    const world = [props, ground, items, this.fxBack, carLayer, front, this.fxFront];
    this.bgCam.ignore(world);
    this.cam.ignore(bg);

    this.backdrop = new Backdrop(this, bg, this.theme);
    const detail = pictureDetail();
    this.backdrop.build(W, H, detail);

    // Weather (rain, storms, snow) is drawn over everything by a third, unzoomed camera.
    this.weather = null;
    this.snowfall = null;
    this.skyCam = null;
    let sky: Phaser.GameObjects.Layer | null = null;
    if (this.theme.weather || this.theme.snow) {
      sky = this.add.layer();
      this.skyCam = this.cameras.add(0, 0, W, H, false, 'weather');
      this.skyCam.ignore([bg, ...world]);
      this.bgCam.ignore(sky);
      this.cam.ignore(sky);
    }
    if (sky && this.theme.snow) {
      const snow = new Snowfall(this, sky, this.theme.snow, START_X);
      snow.build(W, H, detail);
      snow.onChange = (kind) => {
        if (this.mode !== 'playing') return;
        if (kind === 'heavy') this.toast(t('Heavy snow! The road is slippery'), 'info');
        else if (kind === 'light' && this.run.maxX < 1100) this.toast(t("It's starting to snow"), 'info');
        else if (kind === 'clear') this.toast(t('The snow has stopped'), 'info');
      };
      this.snowfall = snow;
    }
    if (sky && this.theme.weather) {
      const weather = new Weather(this, sky, this.theme.weather, this.level.track.seed);
      weather.build(W, H, detail);
      weather.onChange = (s) => {
        if (this.mode !== 'playing') return;
        if (s === 'storm') this.toast(t('Downpour! The road is slippery'), 'info');
        else if (s === 'sunny') this.toast(t('The sun is out'), 'info');
      };
      weather.onThunder = () => sound.play('thunder');
      this.weather = weather;
    }

    // Players' levels may change the gravity of their place.
    this.world = new World({ gravity: new Vec2(0, this.level.gravity ?? this.theme.gravity) });
    this.world.on('begin-contact', (c) => this.onContact(c, 1));
    this.world.on('end-contact', (c) => this.onContact(c, -1));
    this.world.on('post-solve', (c, imp) => this.onImpact(c, imp));
    // Wet roads, snow and mud: the tyres grip less.
    if (this.theme.weather || this.theme.snow || this.level.track.dirt) this.world.on('pre-solve', (c) => this.roadGrip(c));

    this.track = new Track(this.level.track);
    const best = this.levelBest;
    this.chunks = new ChunkManager(
      this,
      this.world,
      this.track,
      this.theme,
      { props, ground, items, front },
      this.texScale,
      new Set(),
      new Set(),
      best > 0 ? START_X + best : 0,
    );

    // A challenge's distance gets a flag on the road; otherwise the leaderboard's record does (unless it's this
    // player's own: their BEST flag shows it).
    if (this.rival) {
      this.chunks.setLeader(START_X + this.rival.distance, `⚔ ${this.rival.username}`);
    } else if (!this.testDrive) {
      void fetchLeader(this.level.id).then((leader) => {
        if (token !== this.runToken || !leader || leader.distance < 20 || isMine(leader)) return;
        this.leader = leader;
        this.chunks.setLeader(START_X + leader.distance, `★ ${leader.username}`);
      });
    }

    // The three start lights hang under the gate's banner (drawn above the gate art).
    const lampY = -2.34; // meters: gate base (0.05) minus the lamp height in the gate drawing (2.39)
    this.lamps = [-0.36, 0, 0.36].map((dx) => {
      const lamp = this.add.image((GATE_X + dx) * PPM, lampY * PPM, 'light-off').setScale((0.14 * PPM) / 15);
      items.add(lamp);
      return lamp;
    });

    // A fence behind the start so you can't reverse off the map.
    this.world
      .createBody({ type: 'static', position: new Vec2(-12.9, -3) })
      .createFixture({ shape: new Box(0.3, 3.2), userData: 'ground' });

    this.car = new Car(this, this.world, carLayer, this.cls, this.body, START_X, this.track.groundY(START_X), this.texScale);
    this.run.lastAngle = this.car.angle;
    this.car.gearbox.onShift = (dir) => {
      if (this.mode === 'playing') sound.play(dir > 0 ? 'shiftUp' : 'shiftDown');
    };
    telemetry.redline = this.cls.redline;
    telemetry.tachMax = this.cls.redline > 8000 ? 16 : 8;
    telemetry.speedMax = this.cls.topSpeed * 3.6 > 112 ? 160 : 120;
    // Race bikes have a colour screen; the others (trail and street bikes) a simple LCD.
    telemetry.cluster = this.body.kind === 'bike' ? (this.body.bike.type === 'race' ? 'race' : 'trail') : 'car';
    telemetry.gears = this.car.gearbox.count;

    this.makeEmitters();

    // (`false`: the page gets these keys too. Phaser would keep them for the game, and W, A, S, D, the Persian letters
    // on the same keys and the arrows would do nothing in a text box over it.)
    this.keys = this.input.keyboard!.addKeys('RIGHT,LEFT,UP,DOWN,W,A,S,D', false) as Record<string, Phaser.Input.Keyboard.Key>;

    this.offs.push(
      bus.on('ui:start', () => {
        // Pressed while the start line is being set up again (the player's progress just came in, say): that one starts.
        if (this.upcoming) this.upcoming.autostart = true;
        else if (this.mode === 'ready') this.startCountdown();
      }),
      bus.on('ui:pause', () => {
        if (this.mode !== 'playing' && this.mode !== 'countdown') return;
        this.resumeMode = this.mode;
        this.mode = 'paused';
        sound.setEngine(false, this.car.rpm, 0);
        sound.setTyres(false);
      }),
      bus.on('ui:resume', () => {
        if (this.mode === 'paused') this.mode = this.resumeMode;
      }),
      bus.on('ui:restart', () => this.startOver(true)),
      bus.on('ui:savequit', () => this.saveAndQuit()),
      bus.on('ui:title', () => this.startOver(false)),
      bus.on('ui:continue', () => this.carryOn()),
      bus.on('ui:giveup', () => this.giveUp()),
      bus.on('ui:input', (inp) => Object.assign(this.touch, inp)),
    );
    this.scale.on('resize', this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.offs.forEach((off) => off());
      this.scale.off('resize', this.onResize, this);
      sound.setEngine(false, 900, 0);
      sound.setTyres(false);
      sound.setRain(0);
      this.weather?.destroy();
      this.snowfall?.destroy();
    });

    this.updateCamera(0, true);
    this.startCamY = this.camY;
    this.chunks.update(this.cam.worldView.left / PPM, this.cam.worldView.right / PPM);
    this.emitHud();
    bus.emit('game:lights', { lit: 0, green: false, show: false });
    if (data?.autostart) this.startCountdown();

    if (import.meta.env.DEV) {
      (window as unknown as Record<string, unknown>).__race = {
        setInput: (gas: boolean, brake: boolean) => Object.assign(this.touch, { gas, brake }),
        setRun: (patch: Partial<ReturnType<typeof freshRun>>) => Object.assign(this.run, patch),
        teleport: (x: number) => {
          this.car.placeOnRoad(x, (at) => this.track.groundY(at));
          this.run.maxX = Math.max(this.run.maxX, x);
          this.updateCamera(0, true);
        },
        /** Turns the car over and drops it from 2 m, to try what happens after a flip. */
        overturn: () => {
          const c = this.car.position.clone();
          for (const b of [this.car.chassis, this.car.wheelRear, this.car.wheelFront]) {
            const p = b.getPosition();
            b.setTransform(new Vec2(c.x - (p.x - c.x), c.y - 2 - (p.y - c.y)), b.getAngle() + Math.PI);
            b.setLinearVelocity(new Vec2(0, 0));
            b.setAngularVelocity(0);
          }
        },
        bridges: () => this.track.bridges.slice(0, 5).map((b) => [Math.round(b.x0), Math.round(b.x1)]),
        bumps: () => this.track.bumpsIn(0, 3000),
        dirt: () => this.track.dirtIn(0, 3000).map((d) => [+d.x0.toFixed(1), +d.x1.toFixed(1)]),
        /** Settles the snow at once to what it is where the car stands (after a teleport). */
        snowNow: () => {
          const snow = this.snowfall;
          if (!snow || !this.theme.snow) return null;
          for (let i = 0; i < 40; i++) snow.update(0.5, this.car.position.x);
          return { snow: +snow.snow.toFixed(2), cloud: +snow.cloud.toFixed(2), cover: +snowCoverAt(this.theme.snow, this.car.position.x).toFixed(2) };
        },
        weather: (sky: 'sunny' | 'cloudy' | 'rain' | 'storm') => {
          this.weather?.debugSet(sky);
          if (this.weather) this.backdrop.setOvercast(this.weather.cloud);
          return this.weather ? { sky: this.weather.sky, grip: +this.weather.grip.toFixed(2) } : null;
        },
        loop: () => ({ time: this.game.loop.time, raw: this.game.loop.rawDelta, frame: this.game.loop.frame }),
        /** Returns a texture as a data URL, to eyeball generated art. */
        texture: (key: string) => (this.textures.get(key).getSourceImage() as HTMLCanvasElement).toDataURL(),
        state: () => ({
          mode: this.mode,
          x: +this.car.position.x.toFixed(2),
          y: +this.car.position.y.toFixed(2),
          angle: +this.car.angle.toFixed(2),
          speed: +this.car.speed.toFixed(2),
          pitch: +wrapAngle(this.car.angle + Math.atan(this.track.slope(this.car.wheelRear.getPosition().x))).toFixed(2),
          fuel: +this.run.fuel.toFixed(1),
          health: +this.run.health.toFixed(1),
          coins: this.run.coins,
          bonus: this.run.bonus,
          contacts: { ...this.car.contacts },
          overTimer: +this.run.overTimer.toFixed(2),
          hasResult: this.run.result !== null,
          price: this.run.price,
          continues: this.run.continues,
          fps: Math.round(this.game.loop.actualFps),
          canvas: [this.size.W, this.size.H],
        }),
      };
    }
  }

  update(time: number): void {
    // (This may give the canvas another size, so it goes first.)
    timePicture(this.game.loop.rawDelta / 1000, this.mode === 'playing');
    // Use the raw frame time: Phaser's smoothed delta is capped at 1/60 s
    // whenever the window loses focus, which would slow the physics down.
    const real = Math.min(this.game.loop.rawDelta / 1000, 0.1);
    this.timeScale += (1 - this.timeScale) * (1 - Math.exp(-real * 1.1));
    const dt = this.mode === 'over' ? real * this.timeScale : real;

    if (this.mode !== 'paused') {
      this.acc += dt;
      let steps = 0;
      while (this.acc >= PHYSICS_STEP && steps < 4) {
        this.step();
        this.acc -= PHYSICS_STEP;
        steps++;
      }
      if (steps === 4) this.acc = 0;
    }
    this.car.render(this.mode === 'paused' ? 1 : this.acc / PHYSICS_STEP);
    // The lights follow the wall clock (not the capped physics time), so a slow
    // frame on a weak device doesn't stretch the countdown.
    const clock = Math.min(this.game.loop.rawDelta / 1000, 2);
    if (this.mode === 'countdown') this.updateCountdown(clock);
    else if (this.lightsShown === 4 && this.mode === 'playing') this.fadeLights(clock);

    this.updateCamera(real);
    const view = this.cam.worldView;
    this.chunks.update(view.left / PPM, view.right / PPM);
    if (this.mode === 'playing') this.checkPickups();
    this.chunks.animate(time);
    if (this.mode !== 'paused') this.emitFx(dt);
    this.backdrop.update(this.camX, this.camY - this.startCamY, this.baseZoom, this.mode === 'paused' ? 0 : real);
    if (this.weather) {
      this.weather.update(this.mode === 'paused' ? 0 : real, this.mode === 'playing');
      this.backdrop.setOvercast(this.weather.cloud);
      sound.setRain(this.mode === 'playing' || this.mode === 'countdown' ? this.weather.rain : 0);
    }
    if (this.snowfall && this.theme.snow) {
      const x = this.car.position.x;
      this.snowfall.update(this.mode === 'paused' ? 0 : real, x);
      this.backdrop.setOvercast(this.snowfall.cloud);
      this.backdrop.setSnow(snowCoverAt(this.theme.snow, x));
      // The wind in a heavy fall (the rain's noise, quieter).
      sound.setRain(this.mode === 'playing' ? Math.max(0, this.snowfall.snow - 0.55) * 0.6 : 0);
    }

    // Engine voice and dashboard.
    const car = this.car;
    const gearNum = car.gearLabel === 'R' || car.gearLabel === 'N' ? 0 : Number(car.gearLabel);
    const engineOn = this.mode === 'playing' || this.mode === 'countdown';
    // Motorcycles rev much higher: the engine sound works on the same scale as a car's, at a higher pitch.
    const soundRpm = car.rpm * Math.min(1, 7000 / this.cls.redline);
    sound.setEngine(engineOn, soundRpm, car.throttle, this.cls.enginePitch, gearNum, car.gearbox.shifting);
    sound.setTyres(engineOn && (car.burnout || car.takingOff), this.mode === 'playing');
    telemetry.rpm = engineOn || this.mode === 'paused' ? car.rpm : 0;
    telemetry.speedKmh = Math.abs(car.forwardSpeed) * 3.6;
    telemetry.gear = car.gearLabel;
    telemetry.shifting = car.gearbox.shifting;
    if (this.mode === 'playing') this.fuelWarnings(real);

    this.hudTimer -= real;
    if (this.hudTimer <= 0 && this.mode === 'playing') {
      this.hudTimer = HUD_INTERVAL;
      this.emitHud();
    }

    if (this.mode === 'over' && this.run.overTimer > 0) {
      this.run.overTimer -= real;
      if (this.run.overTimer <= 0 && this.run.result) this.offerOrOver(this.run.result);
    }
  }

  // ---------------------------------------------------------------- physics

  private step(): void {
    const playing = this.mode === 'playing';
    const waiting = this.mode === 'countdown';
    const k = this.keys;
    const gasDown = this.touch.gas || k.RIGHT.isDown || k.D.isDown || k.UP.isDown || k.W.isDown;
    const brakeDown = this.touch.brake || k.LEFT.isDown || k.A.isDown || k.DOWN.isDown || k.S.isDown;

    this.car.savePose();
    if (waiting) this.takeOff.wait(this.lightsShown, gasDown, brakeDown, PHYSICS_STEP);
    else if (playing && this.takeOff.go(gasDown, PHYSICS_STEP)) this.shootOff();
    this.car.burnout = waiting && this.takeOff.spinning;
    // At the lights you can rev the engine, but the car stays put until green. Carried on after the run ended, it
    // stays put until the player drives; and while the player decides whether to, it doesn't roll away either.
    if (this.hold && (gasDown || brakeDown)) this.hold = false;
    const held = waiting || (playing && this.hold) || (this.mode === 'over' && this.run.price > 0);
    const ground = -Math.atan(this.track.slope(this.car.wheelRear.getPosition().x));
    this.car.drive((playing || waiting) && gasDown, playing && brakeDown, playing && this.run.fuel > 0, PHYSICS_STEP, held, ground);
    this.world.step(PHYSICS_STEP, 8, 3);
    this.afterStep(PHYSICS_STEP);
  }

  /** Sets the start line up again, for the level and vehicle picked by then. Phaser does it at the next frame, not at once. */
  private startOver(autostart: boolean): void {
    // (A run carried on after it ended, and left part-way: it's over now, as it stood then.)
    closeRun(this.runKey);
    this.upcoming = { autostart };
    this.scene.restart(this.upcoming);
  }

  // ---------------------------------------------------------------- start lights

  private startCountdown(): void {
    this.mode = 'countdown';
    this.countdown = 0;
    this.lightsShown = 0;
    this.setLamps(0, false);
    bus.emit('game:lights', { lit: 0, green: false, show: true });
    this.runKey = randomKey();
    this.runStartedAt = performance.now();
    bus.emit('game:runstart', { key: this.runKey, levelId: this.level.id, carId: this.cls.id, test: this.testDrive });
    if (this.testDrive) this.toast(t('Test drive: no coins or records'), 'info');
    else if (this.trial) this.toast(t('Free run from a shared link'), 'info');
    else if (this.rival) this.toast(t("Beat {name}'s {n} m!", { name: this.rival.username, n: this.rival.distance }), 'info');
  }

  private updateCountdown(dt: number): void {
    this.countdown += dt;
    const lit = LIGHT_TIMES.filter((t) => this.countdown >= t).length;
    if (this.countdown >= GREEN_TIME) {
      this.mode = 'playing';
      this.lightsShown = 4;
      this.countdown = 0;
      this.setLamps(3, true);
      sound.play('go');
      // Still spinning, so the next step takes off (step()): it says so right away.
      bus.emit('game:lights', { lit: 3, green: true, show: true, takeOff: this.takeOff.spinning });
      return;
    }
    if (lit !== this.lightsShown) {
      this.lightsShown = lit;
      this.setLamps(lit, false);
      if (lit > 0) sound.play('light');
      bus.emit('game:lights', { lit, green: false, show: true });
    }
  }

  /** Off the line with the wheels spinning, a reward for both pedals at the lights. */
  private shootOff(): void {
    this.car.takeOff();
    this.cam.shake(260, 0.005, true);
    bus.emit('game:lights', { lit: 3, green: true, show: true, takeOff: true });
  }

  /** Keeps the green lights on for a moment after the start, then hides them. */
  private fadeLights(dt: number): void {
    this.countdown += dt;
    if (this.countdown > 1.4) {
      this.lightsShown = 5;
      this.setLamps(0, false);
      bus.emit('game:lights', { lit: 0, green: false, show: false });
    }
  }

  private setLamps(lit: number, green: boolean): void {
    this.lamps.forEach((lamp, i) => lamp.setTexture(green ? 'light-green' : i < lit ? 'light-red' : 'light-off'));
  }

  private onContact(c: Contact, delta: 1 | -1): void {
    const part = groundPart(c);
    if (!part || !this.car) return;
    this.car.contacts[part] = Math.max(0, this.car.contacts[part] + delta);
  }

  /** A tyre's grip on the road: less while it's wet, and less again on mud (knobbly tyres cope best). */
  private roadGrip(c: Contact): void {
    const part = groundPart(c);
    if ((part !== 'rear' && part !== 'front') || !this.car) return;
    const wheel = part === 'rear' ? this.car.wheelRear : this.car.wheelFront;
    const x = wheel.getPosition().x;
    let grip = this.weather ? this.weather.grip : 1;
    if (this.theme.snow) grip *= snowGripAt(this.theme.snow, x);
    if (this.track.dirtAt(x)) grip *= this.cls.mudGrip ?? MUD_GRIP;
    // Set every step: a contact keeps its friction until it's set again.
    c.setFriction(Math.sqrt(c.getFixtureA().getFriction() * c.getFixtureB().getFriction()) * grip);
  }

  private onImpact(c: Contact, imp: ContactImpulse): void {
    const part = groundPart(c);
    if (!part || !this.car) return;
    const n = c.getManifold().pointCount;
    let sum = 0;
    for (let i = 0; i < n; i++) sum += imp.normalImpulses[i] ?? 0;
    const dv = sum / this.car.cls.mass;
    if (part === 'rear' || part === 'front') {
      this.impact.wheel = Math.max(this.impact.wheel, dv);
      return;
    }
    // Both bump stops can hit in the same step: together they take the car's landing.
    const hit = part === 'stop' ? this.impact.stop + dv : dv;
    if (hit > this.impact[part]) {
      this.impact[part] = hit;
      const wm = c.getWorldManifold(null);
      const p = wm?.points[0];
      if (p) {
        this.impact.x = p.x;
        this.impact.y = p.y;
      }
    }
  }

  private afterStep(dt: number): void {
    const run = this.run;
    const car = this.car;
    const cls = car.cls;
    const playing = this.mode === 'playing';

    // Damage from hits on the body (worse on the roof/cabin), and from landings too hard for the springs.
    this.hitCooldown -= dt;
    this.landCooldown -= dt;
    const imp = this.impact;
    if (playing) {
      let damage = 0;
      if (imp.cabin > 2.2) damage += 6 + (imp.cabin - 2.2) * 13;
      if (imp.body > 4.5) damage += (imp.body - 4.5) * 6 * cls.bodyHitScale;
      if (imp.stop > STOP_HIT) damage += (imp.stop - STOP_HIT) * STOP_DAMAGE * cls.bodyHitScale;
      if (damage > 0 && this.hitCooldown <= 0) {
        this.hitCooldown = 0.25;
        run.health = Math.max(0, run.health - damage);
        const power = Phaser.Math.Clamp(damage / 25, 0.3, 1);
        this.sparks.emitParticleAt(imp.x * PPM, imp.y * PPM, Math.round(6 + power * 14));
        sound.play('crash', power);
        this.cam.shake(160, 0.004 + power * 0.008);
        if (run.health <= 0) this.endRun('wreck');
        else if (run.health < cls.health * 0.3 && !run.lowHealthWarned) {
          run.lowHealthWarned = true;
          this.toast(t('Heavy damage! Find a toolbox'), 'warn');
        }
      }
    }
    const landing = Math.max(imp.wheel, imp.stop);
    if (landing > 7 && this.landCooldown <= 0) {
      this.landCooldown = 0.3;
      const power = Phaser.Math.Clamp((landing - 7) / 10, 0.25, 1);
      sound.play('thud', power);
      this.cam.shake(120, 0.002 + power * 0.005);
      for (const w of [car.wheelRear, car.wheelFront]) {
        const p = w.getPosition();
        this.dust.emitParticleAt(p.x * PPM, (p.y + car.def.wheelRadius) * PPM, Math.round(4 + power * 8));
      }
    }
    imp.body = imp.cabin = imp.wheel = imp.stop = 0;

    if (playing) run.fuel = Math.max(0, run.fuel - (cls.fuelIdle + car.throttle * cls.fuelUse) * dt);

    // Air time and flips.
    const angle = car.angle;
    if (car.airborne) {
      run.airTime += dt;
      run.airSpin += angle - run.lastAngle;
    } else {
      if (run.airTime > 0 && playing) this.landed();
      run.airTime = 0;
      run.airSpin = 0;
    }
    run.lastAngle = angle;

    if (playing) {
      const upsideDown = Math.cos(angle) < -0.15;
      const resting = car.contacts.cabin + car.contacts.body > 0 && Math.abs(car.speed) < 2.5;
      run.flipTimer = upsideDown && resting ? run.flipTimer + dt : Math.max(0, run.flipTimer - dt * 2);
      if (run.flipTimer > 1.6) this.endRun('flip');
      // A motorcycle can't be driven on from its side: the run ends once the rider is down on the ground.
      if (car.def.kind === 'bike') {
        const down = car.contacts.cabin > 0 && Math.cos(angle) < 0.4 && Math.abs(car.speed) < 3;
        run.fallTimer = down ? run.fallTimer + dt : Math.max(0, run.fallTimer - dt * 2);
        if (run.fallTimer > 0.8) this.endRun('flip');
      }

      const stopped = run.fuel <= 0 && Math.abs(car.speed) < 0.35 && !car.airborne;
      run.stallTimer = stopped ? run.stallTimer + dt : 0;
      // Out of fuel and not getting any further (e.g. rolling back down a hill) also ends the run.
      run.noProgress = run.fuel <= 0 && car.position.x < run.maxX - 0.5 ? run.noProgress + dt : 0;
      if (run.stallTimer > 1.4 || run.noProgress > 3) this.endRun('fuel');

      run.maxX = Math.max(run.maxX, car.position.x);
      const next = STAGES[run.stage + 1];
      if (next && next.name !== STAGES[run.stage].name && run.maxX - START_X >= next.from) {
        run.stage++;
        // "Hard hills ahead"...: each stage's sentence has its own Persian (test/i18n-content.test.ts checks them all).
        const ahead = `${next.name} hills ahead`;
        this.toast(t(ahead), 'info');
      }
      // In whole meters, as the run will be counted: a run that ends on a record's own meter hasn't passed it.
      const distance = Math.floor(run.maxX - START_X);
      const leader = this.leader;
      if (leader && !run.leaderPassed && distance > leader.distance) {
        run.leaderPassed = true;
        this.celebrate('leader', leader);
      }
      const rival = this.rival;
      if (rival && !run.rivalPassed && distance > rival.distance) {
        run.rivalPassed = true;
        this.celebrate('challenge', rival);
      }
      const record = this.ownRecord;
      if (!run.recordToasted && record > 20 && distance > record) {
        run.recordToasted = true;
        this.toast(t('New record!'), 'bonus');
        sound.play('bonus');
      }
    }
  }

  /** The player's best on the level to go past. (A run carried on after a new best put that in the save: its record is the one from before it.) */
  private get ownRecord(): number {
    return this.run.bestBefore >= 0 ? this.run.bestBefore : this.levelBest;
  }

  /** The records this run goes for (records.ts); none for a test drive. */
  private get records(): RecordMark[] {
    const marks: RecordMark[] = [];
    if (this.testDrive) return marks;
    if (this.rival) marks.push({ kind: 'challenge', username: this.rival.username, distance: this.rival.distance });
    if (this.leader) marks.push({ kind: 'leader', username: this.leader.username, distance: this.leader.distance });
    if (this.ownRecord > 20) marks.push({ kind: 'own', username: '', distance: this.ownRecord });
    return marks;
  }

  /**
   * Says that the last kilometre to a record has begun, once for each record. Not for one less than a kilometre from
   * the start: the display counts down to that one all along.
   */
  private announce(near: RecordAhead): void {
    const { nearToasted } = this.run;
    if (near.distance <= RECORD_NEAR || nearToasted.includes(near.kind)) return;
    nearToasted.push(near.kind);
    const n = Math.max(1, Math.round(near.left / 10) * 10);
    this.toast(near.kind === 'own' ? t('{n} m to your best!', { n }) : t("{n} m to {name}'s record!", { n, name: near.username }), 'bonus');
    sound.play('near');
  }

  private landed(): void {
    const run = this.run;
    if (Math.cos(this.car.angle) < 0.5) return; // landed on the roof: no bonus
    const flips = Math.floor(Math.abs(run.airSpin) / (Math.PI * 2) + 0.15);
    if (flips > 0) {
      const bonus = 50 * flips;
      run.bonus += bonus;
      run.flips += flips;
      const back = run.airSpin < 0;
      const text =
        flips > 1
          ? back
            ? t('Backflip x{flips} +{bonus}', { flips, bonus })
            : t('Frontflip x{flips} +{bonus}', { flips, bonus })
          : back
            ? t('Backflip +{bonus}', { bonus })
            : t('Frontflip +{bonus}', { bonus });
      this.toast(text, 'bonus');
      sound.play('bonus');
    }
    if (run.airTime > 1.0) {
      const bonus = Math.round(run.airTime * 10);
      run.bonus += bonus;
      run.bestAir = Math.max(run.bestAir, run.airTime);
      const s = num(run.airTime, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      this.toast(t('Air time {s}s +{bonus}', { s, bonus }), 'bonus');
      if (flips === 0) sound.play('bonus');
    }
  }

  private endRun(reason: EndReason): void {
    if (this.mode !== 'playing') return;
    this.mode = 'over';
    const run = this.run;
    const distance = Math.max(0, Math.floor(run.maxX - START_X));
    // Read the save again: a sync may have brought in progress from another device during the run.
    const saved = loadSave();
    const prevBest = saved.levelBest[this.level.id] ?? 0;
    // A run that was carried on put its own distance in the save when it first ended: its best is the one from before.
    if (run.bestBefore < 0) run.bestBefore = prevBest;
    const newBest = !this.testDrive && distance > run.bestBefore;
    const earned = run.coins + run.bonus;
    const fresh = earned - run.banked;
    // A test drive from the level editor keeps nothing. A guest's first run in a browser earns half as much again,
    // shown on the game over card (so not on a run they quit).
    const welcome = this.testDrive || reason === 'quit' ? 0 : takeWelcomeBonus(fresh);
    run.welcome += welcome;
    if (!this.testDrive) {
      // The coins are banked as soon as the run ends, even when it's then carried on (all of them again, when it ends
      // again). The server counts them once the run is over (storage.ts, net/sync.ts).
      this.save = bankRun(
        {
          key: this.runKey,
          ...runOnServer(this.runKey),
          levelId: this.level.id,
          carId: this.cls.id,
          distance,
          coins: run.coins,
          bonus: run.bonus,
          reason,
          seconds: (performance.now() - this.runStartedAt) / 1000,
        },
        { levelBest: { ...saved.levelBest, [this.level.id]: Math.max(prevBest, distance) } },
        welcome,
      );
      run.banked = earned;
    }
    run.result = {
      reason,
      levelId: this.level.id,
      carId: this.cls.id,
      bike: this.body.kind === 'bike',
      level: this.level.name,
      stars: starsFor(this.level, distance),
      goals: this.level.goals,
      distance,
      best: this.levelBest,
      newBest,
      coins: run.coins,
      bonus: run.bonus,
      bank: this.save.bank,
      flips: run.flips,
      bestAir: +run.bestAir.toFixed(1),
      test: this.testDrive,
      trial: this.trial,
      welcome: run.welcome,
      challenge: this.rival ? { id: this.rival.id, rival: this.rival.username, target: this.rival.distance, endsAt: this.rival.endsAt } : null,
      beatLeader: run.leaderPassed && this.leader ? { username: this.leader.username, distance: this.leader.distance } : null,
      ahead: recordAhead(distance, this.records),
      continues: run.continues,
      spent: run.spent,
    };
    // Out of fuel, wrecked or flipped over: the run can go on for coins, if the player has them (offerOrOver); each
    // time again costs twice as much.
    const price = continuePrice(distance, run.continues);
    run.price = !this.testDrive && reason !== 'quit' && this.save.bank >= price ? price : 0;
    // A quit run is over at once (saveAndQuit); the others show their end for a moment.
    run.overTimer = reason === 'quit' ? -1 : reason === 'wreck' ? 1.3 : 0.9;
    if (reason === 'wreck') {
      this.timeScale = 0.3;
      const p = this.car.position;
      this.sparks.emitParticleAt(p.x * PPM, p.y * PPM, 30);
      this.smoke.emitParticleAt(p.x * PPM, p.y * PPM, 14);
    }
    if (reason !== 'quit') sound.play('over');
    this.emitHud();
  }

  /** The end of a run has been seen: the offer to carry on when it can (ui:continue or ui:giveup answer it), else game over. */
  private offerOrOver(result: RunResult): void {
    const { reason } = result;
    if (this.run.price <= 0 || reason === 'quit') return this.runOver(result);
    bus.emit('game:offer', {
      reason,
      bike: result.bike,
      distance: result.distance,
      coins: result.coins + result.bonus,
      price: this.run.price,
      bank: this.save.bank,
      continues: this.run.continues,
      ahead: result.ahead,
    });
  }

  /**
   * Paid to carry on (ui:continue): a full tank, the car repaired and back on its wheels where it stopped (or a few
   * meters back, where the road is gentle enough to drive off from), and the run goes on with its coins and distance.
   * Coins spent meanwhile (on another device) end it after all.
   */
  private carryOn(): void {
    const run = this.run;
    if (this.mode !== 'over' || run.price <= 0 || run.overTimer > 0 || !run.result) return;
    const saved = loadSave().bank < run.price ? null : carryRunOn(this.runKey, run.result.distance);
    if (!saved) return this.giveUp();
    this.save = saved;
    run.continues++;
    run.spent += run.price;
    run.price = 0;
    run.result = null;
    run.overTimer = -1;

    const car = this.car;
    const pitch = wrapAngle(car.angle + Math.atan(this.track.slope(car.position.x)));
    const onWheels = car.contacts.rear > 0 && car.contacts.front > 0 && car.contacts.body + car.contacts.cabin === 0 && Math.abs(pitch) < 0.5;
    if (onWheels) {
      car.stop();
    } else {
      const spot = restartSpot((x) => this.track.height(x), car.position.x, START_X, car.def.wheelRear.x, car.def.wheelFront.x);
      car.placeOnRoad(spot, (x) => this.track.groundY(x));
    }
    Object.assign(run, {
      fuel: this.cls.fuelCapacity,
      health: this.cls.health,
      lowFuelWarned: false,
      lowHealthWarned: false,
      beepTimer: 0,
      flipTimer: 0,
      fallTimer: 0,
      stallTimer: 0,
      noProgress: 0,
      airTime: 0,
      airSpin: 0,
      lastAngle: car.angle,
    });
    this.touch = { gas: false, brake: false };
    this.hold = true;
    this.timeScale = 1;
    this.mode = 'playing';
    sound.play('repair');
    // A moment later: the HUD, which shows toasts, comes back once the offer has gone.
    this.time.delayedCall(150, () => this.toast(t('Back on the road!'), 'repair'));
    this.emitHud();
  }

  /** The offer to carry on was turned down (ui:giveup): the run is over. */
  private giveUp(): void {
    const run = this.run;
    if (this.mode !== 'over' || run.price <= 0 || run.overTimer > 0 || !run.result) return;
    run.price = 0;
    this.runOver(run.result);
  }

  /** The run is over for good: its coins can go to the server. */
  private runOver(result: RunResult): void {
    closeRun(this.runKey);
    bus.emit('game:over', result);
  }

  /**
   * Save and quit, from the pause menu: a run that had started ends where it is and keeps its coins and best distance
   * (game:over with the reason quit, so it's counted like any other run). Then the start line again, as for the menu.
   */
  private saveAndQuit(): void {
    if (this.mode === 'paused' && this.resumeMode === 'playing') {
      this.mode = 'playing';
      this.endRun('quit');
      if (this.run.result) this.runOver(this.run.result);
    }
    this.startOver(false);
  }

  // ---------------------------------------------------------------- pickups

  private checkPickups(): void {
    const car = this.car;
    const p = car.position;
    const rw = car.wheelRear.getPosition();
    const fw = car.wheelFront.getPosition();
    const near = (x: number, y: number, w: Vec2, r: number) => (x - w.x) ** 2 + (y - w.y) ** 2 < r * r;
    const art = car.def.art;
    const reach = car.def.wheelRadius + 0.35;
    this.chunks.forPickupsNear(
      p.x - 6,
      p.x + 6,
      (coin) => {
        const { x, y } = coin.spot;
        const l = car.localPoint(x, y);
        const inBody = l.x > art.left - 0.05 && l.x < art.right + 0.05 && l.y > art.top - 0.15 && l.y < car.def.wheelRear.y;
        if (inBody || near(x, y, rw, reach) || near(x, y, fw, reach)) this.takeCoin(coin);
      },
      (pickup) => {
        const l = car.localPoint(pickup.spot.x, pickup.spot.y);
        if (l.x > art.left - 0.3 && l.x < art.right + 0.3 && l.y > art.top - 0.45 && l.y < art.bottom + 0.1) {
          this.takePickup(pickup);
        }
      },
    );
  }

  private takeCoin(coin: LiveCoin): void {
    this.chunks.removeCoin(coin);
    this.run.coins += coin.spot.value;
    sound.play('coin');
    const x = coin.spot.x * PPM;
    const y = coin.spot.y * PPM;
    this.twinkles.emitParticleAt(x, y, coin.spot.value > 5 ? 12 : 5);
    this.tweens.add({
      targets: coin.img,
      y: y - 0.9 * PPM,
      scaleY: coin.img.scaleY * 1.3,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => coin.img.setVisible(false),
    });
    if (coin.spot.value > 5) this.popup(x, y - 0.5 * PPM, `+${num(coin.spot.value)}`, '#ffe066');
  }

  private takePickup(pickup: LivePickup): void {
    this.chunks.removePickup(pickup);
    const run = this.run;
    if (pickup.spot.kind === 'fuel') {
      run.fuel = this.cls.fuelCapacity;
      run.lowFuelWarned = false;
      sound.play('fuel');
    } else {
      run.health = this.cls.health;
      run.lowHealthWarned = false;
      sound.play('repair');
      this.toast(t('Car repaired!'), 'repair');
    }
    const x = pickup.spot.x * PPM;
    const y = pickup.spot.y * PPM;
    this.twinkles.emitParticleAt(x, y, 14);
    for (const target of [pickup.img, pickup.halo]) {
      this.tweens.add({
        targets: target,
        y: y - 1.2 * PPM,
        alpha: 0,
        duration: 380,
        ease: 'Cubic.easeOut',
        onComplete: () => target.setVisible(false),
      });
    }
    if (pickup.spot.kind === 'fuel') this.popup(x, y - 0.6 * PPM, t('FUEL'), '#9dff8a');
    else this.popup(x, y - 0.6 * PPM, t('REPAIR'), '#9fd8ff');
    this.emitHud();
  }

  private fuelWarnings(dt: number): void {
    const run = this.run;
    const frac = run.fuel / this.car.cls.fuelCapacity;
    if (frac < 0.22 && !run.lowFuelWarned) {
      run.lowFuelWarned = true;
      this.toast(t('Low fuel!'), 'warn');
    }
    if (frac < 0.12 && frac > 0) {
      run.beepTimer -= dt;
      if (run.beepTimer <= 0) {
        run.beepTimer = 0.9;
        sound.play('beep');
      }
    }
  }

  // ---------------------------------------------------------------- effects

  private makeEmitters(): void {
    this.dust = this.add.particles(0, 0, this.theme.dust, {
      emitting: false,
      lifespan: { min: 380, max: 820 },
      speedX: { min: -150, max: -30 },
      speedY: { min: -150, max: -40 },
      scale: { start: 0.3, end: 0.95 },
      alpha: { start: 0.55, end: 0 },
      gravityY: 160,
    });
    // Mud thrown up by the tyres: heavier than dust, it falls back quickly.
    this.mud = this.add.particles(0, 0, 'mud', {
      emitting: false,
      lifespan: { min: 300, max: 700 },
      speedX: { min: -230, max: -40 },
      speedY: { min: -230, max: -70 },
      scale: { start: 0.2, end: 0.45 },
      alpha: { start: 0.95, end: 0 },
      gravityY: 560,
    });
    this.smoke = this.add.particles(0, 0, 'smoke', {
      emitting: false,
      lifespan: { min: 600, max: 1000 },
      speedX: { min: -50, max: -15 },
      speedY: { min: -70, max: -30 },
      scale: { start: 0.14, end: 0.55 },
      alpha: { start: 0.32, end: 0 },
    });
    // Smoke off spinning tyres: it stays behind, spreads as it rises, and thins out.
    this.tyreSmoke = this.add.particles(0, 0, 'cloudpuff', {
      emitting: false,
      lifespan: { min: 600, max: 1500 },
      speedX: { min: -230, max: -20 },
      speedY: { min: -120, max: -25 },
      scale: { start: 0.35, end: 2.2 },
      alpha: { start: 0.3, end: 0 },
      tint: [0xffffff, 0xf1f4f8, 0xdde3ea, 0xc9d1db],
      gravityY: -20,
    });
    this.sparks = this.add.particles(0, 0, 'spark', {
      emitting: false,
      lifespan: { min: 250, max: 550 },
      speed: { min: 120, max: 420 },
      angle: { min: 200, max: 340 },
      scale: { start: 0.7, end: 0 },
      gravityY: 700,
    });
    this.twinkles = this.add.particles(0, 0, 'twinkle', {
      emitting: false,
      lifespan: { min: 300, max: 650 },
      speed: { min: 60, max: 240 },
      angle: { min: 0, max: 360 },
      rotate: { min: 0, max: 360 },
      scale: { start: 0.45, end: 0 },
    });
    this.fxBack.add([this.dust, this.mud, this.smoke]);
    // In front of the car, or a front-driven one would hide its own smoke.
    this.fxFront.add([this.tyreSmoke, this.sparks, this.twinkles]);
  }

  private emitFx(dt: number): void {
    const car = this.car;
    const r = car.def.wheelRadius;
    const speed = car.speed;
    for (const [w, tag] of [
      [car.wheelRear, 'rear'],
      [car.wheelFront, 'front'],
    ] as const) {
      if (car.contacts[tag] === 0) {
        this.fxAcc[tag] = 0;
        continue;
      }
      const slip = Math.abs(w.getAngularVelocity() * r - speed);
      const rate = Math.min(70, Math.abs(speed) * 2 + slip * 7 + (car.throttle > 0.5 ? 5 : 0));
      this.fxAcc[tag] += rate * dt;
      if (this.fxAcc[tag] >= 1) {
        const n = Math.floor(this.fxAcc[tag]);
        this.fxAcc[tag] -= n;
        const p = w.getPosition();
        if (this.track.dirtAt(p.x)) this.mud.emitParticleAt(p.x * PPM, (p.y + r * 0.85) * PPM, n + 1);
        else this.dust.emitParticleAt(p.x * PPM, (p.y + r * 0.85) * PPM, n);
      }
      // A burnout and a take-off: smoke as well.
      this.fxAcc.tyres += car.wheelspin(tag) * 65 * dt;
      if (this.fxAcc.tyres >= 1) {
        const n = Math.floor(this.fxAcc.tyres);
        this.fxAcc.tyres -= n;
        const p = w.getPosition();
        this.tyreSmoke.emitParticleAt((p.x - r * 0.4) * PPM, (p.y + r * 0.7) * PPM, n);
      }
    }
    // The whole car trembles while its wheel spins on the spot.
    if (car.burnout && !this.cam.shakeEffect.isRunning) this.cam.shake(90, 0.0015);
    if (this.mode !== 'over' || this.run.result?.reason !== 'fuel') {
      this.fxAcc.smoke += (2.5 + car.throttle * 15) * dt;
      if (this.fxAcc.smoke >= 1) {
        const n = Math.floor(this.fxAcc.smoke);
        this.fxAcc.smoke -= n;
        const t = car.def.tailpipe;
        const p = car.worldPoint(t.x, t.y);
        this.smoke.emitParticleAt(p.x * PPM, p.y * PPM, n);
      }
    }
  }

  private popup(x: number, y: number, text: string, color: string): void {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'Fredoka, Vazirmatn, sans-serif',
        fontStyle: '700',
        fontSize: `${Math.round(0.5 * PPM)}px`,
        color,
        stroke: '#3a2a10',
        strokeThickness: 6,
      })
      .setOrigin(0.5)
      .setResolution(this.texScale);
    this.fxFront.add(t);
    this.tweens.add({
      targets: t,
      y: y - 1.4 * PPM,
      alpha: { from: 1, to: 0 },
      scale: { from: 0.7, to: 1.1 },
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  // ---------------------------------------------------------------- camera & UI

  private updateCamera(dt: number, snap = false): void {
    const car = this.car;
    const p = car.position;
    const speed = Math.abs(car.speed);
    const target = this.baseZoom * Phaser.Math.Linear(1, 0.7, Phaser.Math.Clamp((speed - 5) / 18, 0, 1));
    this.zoom = snap ? target : this.zoom + (target - this.zoom) * (1 - Math.exp(-dt * 1.4));
    this.cam.setZoom(this.zoom);
    const vw = this.cam.width / this.zoom;
    const vh = this.cam.height / this.zoom;
    const ahead = Phaser.Math.Clamp(car.chassis.getLinearVelocity().x * 0.25, -2, 3.5) * PPM;
    const tx = p.x * PPM + vw * 0.16 + ahead;
    const ty = p.y * PPM - vh * 0.06;
    this.camX = snap ? tx : this.camX + (tx - this.camX) * (1 - Math.exp(-dt * 5));
    this.camY = snap ? ty : this.camY + (ty - this.camY) * (1 - Math.exp(-dt * 4));
    this.cam.centerOn(this.camX, this.camY);
  }

  private onResize(size: Phaser.Structs.Size): void {
    const W = size.width;
    const H = size.height;
    // (Its scale on the page changes separately, and is announced as a new size too.)
    if (W === this.size.W && H === this.size.H) return;
    this.size = { W, H };
    this.bgCam.setSize(W, H);
    this.cam.setSize(W, H);
    this.skyCam?.setSize(W, H);
    const detail = pictureDetail();
    this.backdrop.build(W, H, detail);
    this.weather?.build(W, H, detail);
    this.snowfall?.build(W, H, detail);
    const before = this.baseZoom;
    this.baseZoom = this.fitZoom(W, H);
    this.zoom *= this.baseZoom / before;
  }

  private fitZoom(W: number, H: number): number {
    // Motorcycles are small: frame them a little closer.
    const closer = this.body.kind === 'bike' ? 1.18 : 1;
    return Math.min(H / (VIEW_MIN_H * PPM), W / (VIEW_MIN_W * PPM)) * closer;
  }

  /** Best distance on this level. */
  private get levelBest(): number {
    return this.save.levelBest[this.level.id] ?? 0;
  }

  private emitHud(): void {
    const run = this.run;
    const cls = this.car.cls;
    const distance = Math.max(0, Math.floor(run.maxX - START_X));
    const near = recordAhead(distance, this.records, RECORD_NEAR);
    if (near && this.mode === 'playing') this.announce(near);
    bus.emit('game:hud', {
      distance,
      best: this.levelBest,
      near,
      coins: run.coins + run.bonus,
      fuel: run.fuel / cls.fuelCapacity,
      health: run.health / cls.health,
      speedKmh: Math.round(Math.abs(this.car.speed) * 3.6),
    });
  }

  /** The run passed the leaderboard's record, or a challenge's distance: a fanfare, fireworks over the car, and a banner in the HUD. */
  private celebrate(kind: Celebration['kind'], passed: { username: string; distance: number }): void {
    sound.play('record');
    bus.emit('game:celebrate', { kind, username: passed.username, distance: passed.distance });
    if (this.fireworks.length === 0 || !this.fireworks[0].active) {
      this.fireworks = ['fw-gold', 'fw-red', 'fw-green', 'fw-blue', 'fw-pink'].map((key) => {
        const e = this.add.particles(0, 0, key, {
          emitting: false,
          lifespan: { min: 700, max: 1300 },
          speed: { min: 90, max: 300 },
          angle: { min: 0, max: 360 },
          scale: { start: 0.85, end: 0 },
          alpha: { start: 1, end: 0.2 },
          gravityY: 140,
        });
        this.fxFront.add(e);
        return e;
      });
    }
    const bursts = 6;
    for (let i = 0; i < bursts; i++) {
      this.time.delayedCall(120 + i * 260, () => {
        if (this.mode === 'paused' || !this.car) return;
        const p = this.car.position;
        const x = (p.x + Phaser.Math.FloatBetween(-5, 12)) * PPM;
        const y = (p.y - Phaser.Math.FloatBetween(5, 9)) * PPM;
        const a = this.fireworks[i % this.fireworks.length];
        const b = this.fireworks[(i + 2) % this.fireworks.length];
        a.emitParticleAt(x, y, 26);
        b.emitParticleAt(x, y, 12);
        if (i % 2 === 0) sound.play('firework', 0.8);
      });
    }
  }

  private toast(text: string, kind: Toast['kind']): void {
    bus.emit('game:toast', { id: ++this.toastId, text, kind });
  }
}
