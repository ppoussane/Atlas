import { Chain, Vec2, World, type Contact } from 'planck';
import { describe, expect, it } from 'vitest';
import { getCar } from '../src/game/car/carData';
import { groundPart, Vehicle } from '../src/game/car/Vehicle';

const DT = 1 / 60;
const deg = (d: number) => (d * Math.PI) / 180;

/**
 * A road with a hole in it like the one a player got stuck in (both sides as sharp as a V): flat, down at 33° for 6 m,
 * up at 50° for 9 m of height, flat again. No tyre can climb 50° on it from a standstill.
 */
function hole() {
  const world = new World({ gravity: new Vec2(0, 12) });
  const bottom = 6 * Math.tan(deg(33));
  const wallEnd = 6 + 9 / Math.tan(deg(50));
  const pts = [new Vec2(-60, 0), new Vec2(0, 0), new Vec2(6, bottom), new Vec2(wallEnd, bottom - 9), new Vec2(80, bottom - 9)];
  world.createBody({ type: 'static' }).createFixture({ shape: new Chain(pts, false), friction: 0.62, userData: 'ground' });
  // The road's angle under x, as the game works it out for drive() (y is down: downhill is positive).
  const angleAt = (x: number) => (x < 0 || x > wallEnd ? 0 : x < 6 ? deg(33) : -deg(50));
  const cars: Vehicle[] = [];
  const count = (d: 1 | -1) => (c: Contact) => {
    const part = groundPart(c);
    const bodies = [c.getFixtureA().getBody(), c.getFixtureB().getBody()];
    const v = cars.find((v) => bodies.includes(v.chassis) || bodies.includes(v.wheelRear) || bodies.includes(v.wheelFront));
    if (part && v) v.contacts[part] += d;
  };
  world.on('begin-contact', count(1));
  world.on('end-contact', count(-1));
  const car = (id: string, x: number) => {
    const m = getCar(id);
    const v = new Vehicle(world, m.cls, m.body, x, 0);
    cars.push(v);
    return v;
  };
  /** One physics step, driven the way the game drives it. */
  const step = (v: Vehicle, gas: boolean, opts: { canDrive?: boolean; held?: boolean } = {}) => {
    v.drive(gas, false, opts.canDrive ?? true, DT, opts.held ?? false, angleAt(v.wheelRear.getPosition().x));
    world.step(DT, 8, 3);
  };
  return { world, car, step, wallEnd };
}

/** Drives into the hole flat out until it's being pushed out, or gives up. */
function intoTheHole(id: string) {
  const h = hole();
  const v = h.car(id, -25);
  let t = 0;
  let stopped = -1;
  for (; t < 12 && !v.crawling; t += DT) {
    h.step(v, true);
    // Stopped, or sliding back.
    if (v.position.x > 0 && v.forwardSpeed < 0.6 && stopped < 0) stopped = t;
    if (v.forwardSpeed >= 0.6 || v.airborne) stopped = -1;
  }
  return { ...h, v, t, stopped };
}

describe('crawling out', () => {
  it('pushes a car out of a hole it drove into and stopped dead in', () => {
    const { v, step, t, stopped, wallEnd } = intoTheHole('bentley-continental-gt');
    // Flat out into the hole, the nose digs into the far side and the car stops at the bottom; held there with the
    // gas down for a second, it gets a push.
    expect(v.crawling, 'being pushed').toBe(true);
    expect(v.position.x).toBeLessThan(wallEnd);
    expect(t - stopped).toBeGreaterThan(0.95);
    // Up the far side at a crawl, over the top, and on by itself.
    let fastest = 0;
    let out = -1;
    for (let s = 0; s < 15 && out < 0; s += DT) {
      step(v, true);
      if (v.position.x < wallEnd - 3) fastest = Math.max(fastest, v.forwardSpeed);
      if (v.position.x > wallEnd + 6) out = s;
    }
    expect(out, 'out of the hole').toBeGreaterThan(0);
    expect(fastest).toBeLessThan(4);
    for (let s = 0; s < 3; s += DT) step(v, true);
    expect(v.crawling).toBe(false);
    expect(v.forwardSpeed).toBeGreaterThan(5);
  });

  it('stops pushing as soon as the gas comes up', () => {
    const { v, step } = intoTheHole('toyota-corolla-cross');
    expect(v.crawling).toBe(true);
    step(v, false);
    expect(v.crawling).toBe(false);
  });

  it("doesn't push a car that's driving, waiting at the lights, out of fuel, off the gas or upside down", () => {
    const cases: [string, (h: ReturnType<typeof hole>, v: Vehicle) => void][] = [
      ['driving', (h, v) => h.step(v, true)],
      ['at the lights', (h, v) => h.step(v, true, { held: true })],
      ['out of fuel', (h, v) => h.step(v, true, { canDrive: false })],
      ['off the gas', (h, v) => h.step(v, false)],
    ];
    for (const [name, drive] of cases) {
      const h = hole();
      const v = h.car('toyota-corolla-cross', -50);
      let pushed = false;
      for (let t = 0; t < 3; t += DT) {
        drive(h, v);
        pushed ||= v.crawling;
      }
      expect(pushed, name).toBe(false);
    }
    // On its roof, wheels spinning in the air.
    const h = hole();
    const v = h.car('toyota-corolla-cross', -40);
    const c = v.chassis.getPosition().clone();
    for (const b of [v.chassis, v.wheelRear, v.wheelFront]) {
      const p = b.getPosition();
      b.setTransform(new Vec2(2 * c.x - p.x, 2 * c.y - p.y - 4), b.getAngle() + Math.PI);
    }
    for (let t = 0; t < 2; t += DT) h.step(v, false);
    let pushed = false;
    for (let t = 0; t < 3; t += DT) {
      h.step(v, true);
      pushed ||= v.crawling;
    }
    expect(Math.cos(v.angle)).toBeLessThan(-0.5);
    expect(pushed, 'upside down').toBe(false);
  });
});
