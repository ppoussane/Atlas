import { Chain, Vec2, World, type Contact } from 'planck';
import { describe, expect, it } from 'vitest';
import { CARS, type CarModel } from '../src/game/car/carData';
import { groundPart, Vehicle, wrapAngle } from '../src/game/car/Vehicle';
import { CONTINUE_PER_KM, continuePrice, restartSpot } from '../src/game/continues';
import { getLevel } from '../src/game/levels';
import { Track } from '../src/game/world/track';

const DT = 1 / 60;
const REAR = -1.3;
const FRONT = 1.3;

describe('what carrying on a run costs', () => {
  it('goes up by CONTINUE_PER_KM for every kilometre started', () => {
    expect(continuePrice(0, 0)).toBe(CONTINUE_PER_KM);
    expect(continuePrice(420, 0)).toBe(100);
    expect(continuePrice(999, 0)).toBe(100);
    expect(continuePrice(1000, 0)).toBe(200);
    expect(continuePrice(1999, 0)).toBe(200);
    expect(continuePrice(2500, 0)).toBe(300);
    expect(continuePrice(10_400, 0)).toBe(1100);
    expect(continuePrice(-5, 0)).toBe(100);
  });

  it('doubles for every time the run was carried on before', () => {
    expect(continuePrice(1200, 1)).toBe(400);
    expect(continuePrice(1500, 2)).toBe(800);
    // Further along as well: 300 for the third kilometre, four times over.
    expect(continuePrice(2300, 2)).toBe(1200);
    expect(continuePrice(400, 5)).toBe(3200);
  });
});

describe('where a car goes back on the road', () => {
  it('stays where it stopped on gentle road', () => {
    expect(restartSpot(() => 0, 300, 2, REAR, FRONT)).toBe(300);
    const gentle = (x: number) => x * 0.2;
    expect(restartSpot(gentle, 300, 2, REAR, FRONT)).toBe(300);
  });

  it('goes back down a climb too steep to drive off from, to the nearest gentle road', () => {
    // Flat until 100 m, then up at 0.5 (rise over run).
    const ramp = (x: number) => (x < 100 ? 0 : (x - 100) * 0.5);
    const spot = restartSpot(ramp, 110, 2, REAR, FRONT);
    expect(spot + FRONT).toBeLessThan(100);
    expect(spot).toBeGreaterThan(97);
    // Never before the start line.
    expect(restartSpot(ramp, 103, 102, REAR, FRONT)).toBeGreaterThanOrEqual(102);
  });

  it("doesn't put a car down over a speed bump", () => {
    // Rasht's: 2 m long and 17 cm high, at 1,004 m. With the car's middle over it, its wheels stand on flat road.
    const track = new Track(getLevel('rasht').track);
    const spot = restartSpot((s) => track.height(s), 1004, 2, REAR, FRONT);
    expect(spot + FRONT).toBeLessThan(1003.25);
  });

  it('takes the gentlest road in reach when none is gentle, and stays put when it is all the same', () => {
    // Up at 0.4 until 200 m, at 0.6 after.
    const steep = (x: number) => (x < 200 ? x * 0.4 : 80 + (x - 200) * 0.6);
    const spot = restartSpot(steep, 210, 2, REAR, FRONT);
    expect(spot + FRONT).toBeLessThan(200);
    expect(spot).toBeGreaterThan(195);
    expect(restartSpot((x) => x * 0.6, 210, 2, REAR, FRONT)).toBe(210);
  });
});

/** A stretch of a level's road the way the game builds it, with one vehicle's contacts with it counted. */
function road(levelId: string, x0: number, x1: number) {
  const level = getLevel(levelId);
  const track = new Track(level.track);
  const world = new World({ gravity: new Vec2(0, level.gravity ?? level.theme.gravity) });
  const pts: Vec2[] = [];
  for (let x = x0; x <= x1; x += 0.25) pts.push(new Vec2(x, track.groundY(x)));
  world.createBody({ type: 'static' }).createFixture({ shape: new Chain(pts, false), friction: level.theme.friction, userData: 'ground' });
  let car: Vehicle | null = null;
  const count = (d: 1 | -1) => (c: Contact) => {
    const part = groundPart(c);
    if (part && car) car.contacts[part] = Math.max(0, car.contacts[part] + d);
  };
  world.on('begin-contact', count(1));
  world.on('end-contact', count(-1));
  const place = (m: CarModel, x: number) => (car = new Vehicle(world, m.cls, m.body, x, track.groundY(x)));
  /** One physics step, driven the way the game drives it (`held`: on its brakes, as it waits after being put back). */
  const step = (v: Vehicle, gas: boolean, held = false) => {
    v.drive(gas, false, true, DT, held, -Math.atan(track.slope(v.wheelRear.getPosition().x)));
    world.step(DT, 8, 3);
  };
  return { track, world, place, step };
}

/** Turns a vehicle over and drops it from `lift` meters over the road at x: it comes down on its roof. */
function overturn(v: Vehicle, x: number, y: number): void {
  const c = v.chassis.getPosition().clone();
  for (const b of [v.chassis, v.wheelRear, v.wheelFront]) {
    const p = b.getPosition();
    b.setTransform(new Vec2(x - (p.x - c.x), y - (p.y - c.y)), b.getAngle() + Math.PI);
    b.setLinearVelocity(new Vec2(0, 0));
    b.setAngularVelocity(0);
  }
}

describe('carrying on after a crash', () => {
  // The steepest stretch of the first level's hard part, and Rasht's speed bump and mud at 1 km.
  for (const [levelId, at] of [
    ['alps', 0],
    ['rasht', 1004],
  ] as const) {
    it(`stands every vehicle back on its wheels, and it drives off (${levelId})`, () => {
      const { track } = road(levelId, 0, 1);
      // Where it crashed: the steepest climb between 820 and 980 m on the first level; on the speed bump on Rasht.
      let x: number = at;
      if (!x) {
        let steepest = 0;
        for (let s = 820; s < 980; s += 0.5) {
          if (track.slope(s) > steepest) {
            steepest = track.slope(s);
            x = s;
          }
        }
        expect(steepest, 'a climb steep enough to matter').toBeGreaterThan(0.4);
      }
      for (const m of CARS) {
        const { place, step, world } = road(levelId, x - 60, x + 80);
        const v = place(m, x - 40);
        for (let s = 0; s < 1; s += DT) world.step(DT, 8, 3);
        // Wherever it comes down (on a climb this steep, it may roll back onto its wheels or further down)...
        overturn(v, x, track.groundY(x) - 3);
        for (let s = 0; s < 3; s += DT) step(v, false);

        const spot = restartSpot((s) => track.height(s), v.position.x, x - 55, m.body.wheelRear.x, m.body.wheelFront.x);
        v.placeOnRoad(spot, (s) => track.groundY(s));
        // Down on its wheels gently: no part of it in the road to be thrown out of (cars are put down at their resting
        // height; motorcycles' springs aren't preloaded, so they settle a few centimetres). Then it waits on its brakes.
        let fastest = 0;
        let spin = 0;
        for (let s = 0; s < 1.5; s += DT) {
          step(v, false, true);
          fastest = Math.max(fastest, v.chassis.getLinearVelocity().length());
          spin = Math.max(spin, Math.abs(v.chassis.getAngularVelocity()));
        }
        const bike = m.body.kind === 'bike';
        expect(fastest, `${m.cls.id} put down gently`).toBeLessThan(bike ? 1.2 : 0.4);
        expect(spin, `${m.cls.id} put down level`).toBeLessThan(bike ? 1 : 0.2);
        const pitch = wrapAngle(v.angle + Math.atan(track.slope(v.position.x)));
        expect(Math.abs(pitch), `${m.cls.id} level with the road`).toBeLessThan(0.15);
        expect(v.contacts.rear > 0 && v.contacts.front > 0, `${m.cls.id} on both wheels`).toBe(true);
        expect(v.contacts.body + v.contacts.cabin, `${m.cls.id} nothing else on the road`).toBe(0);
        expect(Math.abs(v.position.x - spot), `${m.cls.id} where it was put`).toBeLessThan(0.3);

        // (The weakest cars only crawl up the climb to Rasht's speed bump from a standstill: 6 or 7 m in 4 s.)
        for (let s = 0; s < 4; s += DT) step(v, true);
        expect(v.position.x - spot, `${m.cls.id} drives off`).toBeGreaterThan(5);
      }
      // (Every vehicle, about ten seconds of driving each: a few seconds' work, longer with the other tests alongside.)
    }, 30_000);
  }
});
