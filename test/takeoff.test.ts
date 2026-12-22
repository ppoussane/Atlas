import { Chain, Vec2, World, type Contact } from 'planck';
import { describe, expect, it } from 'vitest';
import { CARS, getCar, type CarModel } from '../src/game/car/carData';
import { applyUpgrades } from '../src/game/car/upgrades';
import { groundPart, Vehicle, wrapAngle } from '../src/game/car/Vehicle';
import { LEVELS, type LevelDef } from '../src/game/levels';
import { TakeOff, TAKEOFF_EARLY, TAKEOFF_LATE } from '../src/game/takeoff';
import { Track } from '../src/game/world/track';

const DT = 1 / 60;
const SECOND_LIGHT = 1.1;
const THIRD_LIGHT = 1.75;
const GREEN = 2.4;

type Pedals = 'none' | 'gas' | 'rear' | 'both';

/** A start with the pedals pressed as told, a second past green: when the wheel spun and when it took off. */
function start(pedals: (t: number) => Pedals) {
  const trick = new TakeOff();
  let spunFrom = -1;
  let spunTo = -1;
  let tookOff = -1;
  for (let i = 0; i < (GREEN + 1) / DT; i++) {
    const t = i * DT;
    const p = pedals(t);
    const gas = p === 'gas' || p === 'both';
    const rear = p === 'rear' || p === 'both';
    if (t >= GREEN) {
      if (!trick.go(gas, DT)) continue;
      expect(tookOff, 'takes off once').toBe(-1);
      tookOff = t;
    } else {
      trick.wait(t >= THIRD_LIGHT ? 3 : t >= SECOND_LIGHT ? 2 : 1, gas, rear, DT);
      if (!trick.spinning) continue;
      if (spunFrom < 0) spunFrom = t;
      spunTo = t;
    }
  }
  return { spunFrom, spunTo, tookOff };
}

describe('the trick of the start lights', () => {
  it('spins the wheel from the second light, and takes off on green', () => {
    const { spunFrom, spunTo, tookOff } = start((t) => (t < 1.3 ? 'none' : t < 1.9 ? 'both' : 'gas'));
    expect(spunFrom).toBeCloseTo(1.3, 1);
    expect(spunTo).toBeCloseTo(GREEN, 1);
    expect(tookOff).toBeCloseTo(GREEN, 1);
  });

  it('counts both pedals held since before the second light, and held past green', () => {
    const { spunFrom, tookOff } = start(() => 'both');
    expect(spunFrom).toBeCloseTo(SECOND_LIGHT, 1);
    expect(tookOff).toBeCloseTo(GREEN, 1);
  });

  it('does nothing for one pedal, or for both only after the third light', () => {
    for (const pedals of [() => 'gas', () => 'rear', (t: number) => (t < THIRD_LIGHT + 0.05 ? 'gas' : 'both')] as ((t: number) => Pedals)[]) {
      expect(start(pedals)).toEqual({ spunFrom: -1, spunTo: -1, tookOff: -1 });
    }
  });

  it('forgives letting go a moment before the third light, but no more than that', () => {
    const letGoAt = (at: number) => start((t) => (t < SECOND_LIGHT ? 'none' : t < at ? 'both' : 'gas'));
    expect(letGoAt(THIRD_LIGHT - TAKEOFF_EARLY + 0.04).tookOff).toBeCloseTo(GREEN, 1);
    const early = letGoAt(THIRD_LIGHT - TAKEOFF_EARLY - 0.1);
    expect(early.tookOff).toBe(-1);
    expect(early.spunTo).toBeLessThan(THIRD_LIGHT);
  });

  it('waits a moment on green for the gas, with the wheel stopped meanwhile', () => {
    const gasAt = (at: number) => start((t) => (t < SECOND_LIGHT ? 'none' : t < 1.8 ? 'both' : t < at ? 'none' : 'gas'));
    const late = gasAt(GREEN + 0.3);
    expect(late.spunTo).toBeCloseTo(1.8, 1);
    expect(late.tookOff).toBeCloseTo(GREEN + 0.3, 1);
    expect(gasAt(GREEN + TAKEOFF_LATE + 0.1).tookOff).toBe(-1);
  });
});

/** A vehicle at the start of a road (flat, or a level's), upgraded this far. */
function atTheLights(m: CarModel, upgrades: number, level?: { def: LevelDef; track: Track }) {
  const def = level?.def;
  const track = level?.track;
  const world = new World({ gravity: new Vec2(0, def ? (def.gravity ?? def.theme.gravity) : 12) });
  const pts = [new Vec2(-40, 0), new Vec2(300, 0)];
  if (track) {
    pts.length = 0;
    for (let x = -12; x <= 120; x += 0.25) pts.push(new Vec2(x, track.groundY(x)));
  }
  world.createBody({ type: 'static' }).createFixture({ shape: new Chain(pts, false), friction: def ? def.theme.friction : 0.62, userData: 'ground' });
  const cls = applyUpgrades(m.cls, { engine: upgrades, tires: upgrades, suspension: upgrades, fuel: upgrades, body: upgrades });
  const v = new Vehicle(world, cls, m.body, 2, track ? track.groundY(2) : 0);
  const count = (d: 1 | -1) => (c: Contact) => {
    const part = groundPart(c);
    if (part) v.contacts[part] = Math.max(0, v.contacts[part] + d);
  };
  world.on('begin-contact', count(1));
  world.on('end-contact', count(-1));
  /** Drives for this long the way the game does, gas down (and rear as well, or not), and calls back after every step. */
  const drive = (secs: number, held: boolean, after?: () => void, rear = false) => {
    for (let t = 0; t < secs; t += DT) {
      const ground = track ? -Math.atan(track.slope(v.wheelRear.getPosition().x)) : 0;
      v.drive(true, rear, !held, DT, held, ground);
      world.step(DT, 8, 3);
      after?.();
    }
  };
  /** Up to green, with the wheel spinning on the spot since shortly after the second light or not. */
  const wait = (burnout: boolean) => {
    drive(1.3, true);
    v.burnout = burnout;
    drive(GREEN - 1.3, true);
  };
  const go = (burnout: boolean) => {
    v.burnout = false;
    if (burnout) v.takeOff();
  };
  return { v, drive, wait, go };
}

const tread = (v: Vehicle, w: 'rear' | 'front') => (w === 'rear' ? v.wheelRear : v.wheelFront).getAngularVelocity() * v.def.wheelRadius;

describe('a vehicle taking off', () => {
  it('spins its driven wheel on the spot, and only that one', () => {
    for (const m of CARS) {
      const { v, wait } = atTheLights(m, 0);
      const x = v.position.x;
      wait(true);
      const driven = m.cls.rearShare >= 0.5 ? 'rear' : 'front';
      const other = driven === 'rear' ? 'front' : 'rear';
      expect(tread(v, driven), m.cls.id).toBeGreaterThan(15);
      expect(Math.abs(tread(v, other)), m.cls.id).toBeLessThan(0.5);
      expect(Math.abs(v.position.x - x), `${m.cls.id} stays where it is`).toBeLessThan(0.15);
      expect(v.wheelspin(driven), m.cls.id).toBeGreaterThan(0.9);
      expect(v.wheelspin(other), m.cls.id).toBeLessThan(0.05);
      expect(v.gearLabel).toBe('1');
    }
  });

  it('gets away faster than from a normal start, whatever the vehicle and its upgrades, without tipping', () => {
    for (const m of CARS) {
      for (const upgrades of [0, 4, 8]) {
        const after = [false, true].map((burnout) => {
          const { v, drive, wait, go } = atTheLights(m, upgrades);
          wait(burnout);
          go(burnout);
          let lasted = 0;
          let nose = 0;
          drive(2, false, () => {
            if (v.takingOff) lasted += DT;
            nose = Math.max(nose, -wrapAngle(v.angle));
          });
          return { x: v.position.x, lasted, nose };
        });
        const name = `${m.cls.id}, upgraded ${upgrades} times`;
        const [normal, tookOff] = after;
        expect(tookOff.x - normal.x, `${name}: ahead after 2 seconds`).toBeGreaterThan(1.5);
        expect(tookOff.x - normal.x, `${name}: ahead, but not by a mile`).toBeLessThan(12);
        expect(tookOff.lasted, name).toBeGreaterThan(0.5);
        expect(tookOff.lasted, name).toBeLessThan(1);
        expect(tookOff.nose, `${name}: its front stays low`).toBeLessThan(0.35);
        expect(normal.lasted, name).toBe(0);
      }
    }
  }, 30_000);

  it('is over when the gas is let go, and leaves the tyres as they were', () => {
    const { v, drive, wait, go } = atTheLights(getCar('bmw-m4'), 0);
    const grip = () => v.wheelRear.getFixtureList()!.getFriction();
    const before = grip();
    wait(true);
    expect(grip()).toBeLessThan(before);
    go(true);
    drive(0.2, false);
    expect(v.takingOff).toBe(true);
    v.drive(false, false, true, DT);
    expect(v.takingOff).toBe(false);
    expect(v.wheelspin('rear')).toBe(0);
    expect(grip()).toBe(before);
  });

  it('drives off all the same with both pedals still down: the gas wins', () => {
    const x = [false, true].map((rear) => {
      const { v, drive, wait, go } = atTheLights(getCar('peugeot-206'), 0);
      wait(true);
      go(true);
      drive(1.5, false, () => expect(v.gearLabel).toMatch(/^[1-5]$/), rear);
      return v.position.x;
    });
    expect(x[1]).toBeCloseTo(x[0], 5);
  });

  it('gets through the start of every level on its wheels', () => {
    for (const def of LEVELS) {
      const track = new Track(def.track);
      // Heavy, light and high, and the quickest there is.
      for (const id of ['toyota-lc300', 'kawasaki-klx300', 'yamaha-yzf-r1']) {
        for (const upgrades of [0, 8]) {
          const { v, drive, wait, go } = atTheLights(getCar(id), upgrades, { def, track });
          wait(true);
          go(true);
          drive(2, false, () => {
            const upsideDown = Math.cos(v.angle) < 0.2 && v.contacts.cabin + v.contacts.body > 0;
            expect(upsideDown, `${id} in ${def.id}, upgraded ${upgrades} times, at ${v.position.x.toFixed(0)} m`).toBe(false);
          });
          expect(v.position.x, `${id} in ${def.id}`).toBeGreaterThan(14);
        }
      }
    }
  }, 30_000);
});
