import { Chain, Vec2, World, type Contact } from 'planck';
import { describe, expect, it } from 'vitest';
import { CARS, type CarModel } from '../src/game/car/carData';
import { applyUpgrades } from '../src/game/car/upgrades';
import { groundPart, Vehicle, wrapAngle } from '../src/game/car/Vehicle';

const DT = 1 / 60;
const BIKES = CARS.filter((m) => m.body.kind === 'bike');
const deg = (d: number) => (d * Math.PI) / 180;
/** About as grippy as most levels' roads: grippy enough for a strong engine to lift a front wheel. */
const ROAD = 0.95;

/** A motorcycle on a flat road, or at the foot of a hill this steep (degrees) 12 m on; or in the air, tilted this far. */
function ride(m: CarModel, upgrades: number, { hill = 0, tilt = 0, up = 0 } = {}) {
  const world = new World({ gravity: new Vec2(0, 12) });
  const slope = Math.tan(deg(hill));
  // The hill starts with a bend, like the levels' own.
  const y = (x: number) => (x < 12 ? 0 : x < 20 ? -(slope * (x - 12) ** 2) / 16 : -slope * (x - 16));
  const pts: Vec2[] = [];
  for (let x = -60; x <= 700; x += 0.5) pts.push(new Vec2(x, y(x)));
  world.createBody({ type: 'static' }).createFixture({ shape: new Chain(pts, false), friction: ROAD, userData: 'ground' });
  const cls = applyUpgrades(m.cls, { engine: upgrades, tires: upgrades, suspension: upgrades, fuel: upgrades, body: upgrades });
  const v = new Vehicle(world, cls, m.body, 0, 0);
  const count = (d: 1 | -1) => (c: Contact) => {
    const part = groundPart(c);
    if (part) v.contacts[part] = Math.max(0, v.contacts[part] + d);
  };
  world.on('begin-contact', count(1));
  world.on('end-contact', count(-1));
  if (tilt !== 0 || up > 0) {
    // Turned round its middle, wheels and all, and lifted off the road.
    const at = v.chassis.getPosition().clone();
    for (const b of [v.chassis, v.wheelRear, v.wheelFront]) {
      const p = b.getPosition();
      const [dx, dy] = [p.x - at.x, p.y - at.y];
      b.setTransform(new Vec2(at.x + dx * Math.cos(tilt) - dy * Math.sin(tilt), at.y - up + dx * Math.sin(tilt) + dy * Math.cos(tilt)), tilt);
    }
  }
  /** The road's angle under the rear wheel, and the bike's against it (nose up is negative). */
  const road = () => {
    const x = v.wheelRear.getPosition().x;
    return Math.atan2(y(x + 0.25) - y(x - 0.25), 0.5);
  };
  const pitch = () => wrapAngle(v.angle - road());
  /** Rides on for this long with a pedal down (or neither), the way the game does. */
  const go = (secs: number, pedal: 'gas' | 'rear' | 'none', after?: () => void) => {
    for (let t = 0; t < secs - DT / 2; t += DT) {
      v.drive(pedal === 'gas', pedal === 'rear', true, DT, false, road());
      world.step(DT, 8, 3);
      after?.();
    }
  };
  return { v, go, pitch };
}

const each = (levels: number[], check: (m: CarModel, upgrades: number, name: string) => void) => {
  for (const m of BIKES) for (const n of levels) check(m, n, `${m.cls.id}, upgraded ${n} times`);
};

describe("a motorcycle's gas", () => {
  it('comes in gently, however strong the engine', () => {
    each([0, 4, 8], (m, n, name) => {
      const { v, go } = ride(m, n);
      go(1.5, 'gas');
      go(0.4, 'none');
      const before = v.speed;
      go(0.3, 'gas');
      expect(v.speed - before, `${name}: a touch of the gas`).toBeLessThan(1.6);
      go(0.7, 'gas');
      expect(v.speed - before, `${name}: a second of it`).toBeGreaterThan(3);
      // However long it was held before: 8 seconds flat out, then slowed down at once and the gas up for a moment.
      go(8, 'gas');
      for (const b of [v.chassis, v.wheelRear, v.wheelFront]) b.setLinearVelocity(new Vec2(4, 0));
      for (const w of [v.wheelRear, v.wheelFront]) w.setAngularVelocity(4 / m.body.wheelRadius);
      go(0.4, 'none');
      const slow = v.speed;
      go(0.3, 'gas');
      expect(v.speed - slow, `${name}: a touch of it after a long ride`).toBeLessThan(1.6);
    });
  });

  it('keeps the front wheel down from a standing start, flat out', () => {
    each([0, 4, 8], (m, n, name) => {
      const { v, go, pitch } = ride(m, n);
      let nose = 0;
      let onOneWheel = 0;
      go(4, 'gas', () => {
        nose = Math.max(nose, -pitch());
        if (v.contacts.front === 0 && v.contacts.rear > 0) onOneWheel += DT;
      });
      expect(nose, name).toBeLessThan(0.2);
      expect(onOneWheel, name).toBeLessThan(0.5);
      expect(v.position.x, `${name}: still quick`).toBeGreaterThan(38);
    });
  });

  it('takes it up a steep hill without falling over backwards', () => {
    each([0, 4, 8], (m, n, name) => {
      const { v, go, pitch } = ride(m, n, { hill: 35 });
      let nose = 0;
      go(12, 'gas', () => (nose = Math.max(nose, -pitch())));
      expect(nose, name).toBeLessThan(0.8);
      expect(v.position.x, name).toBeGreaterThan(50);
    });
  });
});

describe("a motorcycle's balance", () => {
  it('leans back in the air slowly with gas held since before the jump, and at once with a new press', () => {
    each([0, 8], (m, n, name) => {
      const jump = ride(m, n, { up: 40 });
      // One step on the road with the gas down first: it was held when the bike left the road.
      jump.v.contacts.rear = 1;
      jump.go(DT, 'gas');
      jump.v.contacts.rear = 0;
      jump.go(0.8, 'gas');
      expect(-jump.pitch(), `${name}: held`).toBeLessThan(deg(25));
      const press = ride(m, n, { up: 40 });
      press.go(DT, 'none');
      press.go(0.3, 'gas');
      expect(-press.pitch(), `${name}: a short press`).toBeLessThan(deg(15));
      press.go(0.7, 'gas');
      expect(-press.pitch(), `${name}: a longer one`).toBeGreaterThan(deg(80));
    });
  });

  it('still turns a whole backflip in a long jump', () => {
    each([0, 8], (m, n, name) => {
      const { v, go } = ride(m, n, { up: 60 });
      go(DT, 'none');
      go(2.3, 'gas');
      expect(-v.angle, name).toBeGreaterThan(deg(340));
    });
  });

  it('brings itself level in the air with neither pedal down', () => {
    each([0, 8], (m, n, name) => {
      for (const tilt of [-0.5, 0.5]) {
        const { go, pitch } = ride(m, n, { up: 40, tilt });
        go(1.2, 'none');
        expect(Math.abs(pitch()), `${name}, from ${tilt}`).toBeLessThan(0.08);
      }
    });
  });

  it('comes back faster with the pedal that brings it back', () => {
    each([0, 8], (m, n, name) => {
      for (const [tilt, pedal] of [
        [-0.9, 'rear'],
        [0.9, 'gas'],
      ] as const) {
        const alone = ride(m, n, { up: 40, tilt });
        const helped = ride(m, n, { up: 40, tilt });
        alone.go(0.5, 'none');
        helped.go(0.5, pedal);
        expect(Math.abs(helped.pitch()), `${name}, ${pedal}`).toBeLessThan(Math.abs(alone.pitch()) - 0.1);
      }
    });
  });

  it('lands on one wheel and comes down onto both, unless it lands standing up', () => {
    each([0, 8], (m, n, name) => {
      for (const tilt of [-0.8, 0.6]) {
        const { v, go, pitch } = ride(m, n, { up: 1.2, tilt });
        // Falls the last metre without the rider's help.
        go(2.5, 'none');
        expect(v.contacts.rear > 0 && v.contacts.front > 0, `${name}, from ${tilt}: on both wheels`).toBe(true);
        expect(Math.abs(pitch()), name).toBeLessThan(0.1);
      }
      const lost = ride(m, n, { up: 1.2, tilt: -2.1 });
      lost.go(2.5, 'none');
      expect(Math.cos(lost.v.angle), `${name}: thrown off`).toBeLessThan(0.5);
    });
  });
});
