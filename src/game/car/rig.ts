import { Circle, Polygon, RopeJoint, Vec2, WheelJoint, type Body, type World } from 'planck';
import { forkGeometry } from './bikeDraw';
import type { CarClass, CarBodyDef, VehicleBody } from './carData';

// The physics of a vehicle, without any drawing (so tests can drive it too): a chassis and two wheels on sprung
// wheel joints.

/** In the air a car's wheels hang at most this far below where they're drawn (m): the dampers' full stretch. */
export const DROOP = 0.1;

/** How far above its wheel's centre the droop rope is tied to the chassis (m). Any length longer than the travel works. */
const ROPE = 1;

export interface Rig {
  chassis: Body;
  wheelRear: Body;
  wheelFront: Body;
  jointRear: WheelJoint;
  jointFront: WheelJoint;
}

/**
 * How much a car's springs are squeezed already when it stands still (m, rear and front), so that it stands at its
 * drawn height with each wheel in the middle of its arch. Without it a spring is free at the drawn height, and the
 * car's weight pushed it 7 to 40 cm lower: low cars sat with their tyres half hidden behind the body.
 *
 * A wheel joint's spring is as stiff as its effective mass times (2π · frequency)², which is how planck works it out,
 * and each spring carries the part of the chassis's weight its wheel's distance from the centre of mass gives it.
 * Motorcycles keep their sag: they have no wheel arches, and their riding was tuned that way.
 */
export function springPreload(cls: CarClass, def: VehicleBody, gravity: number): [rear: number, front: number] {
  if (def.kind !== 'car') return [0, 0];
  const xr = def.wheelRear.x;
  const xf = def.wheelFront.x;
  const wheelMass = cls.wheelDensity * Math.PI * def.wheelRadius ** 2;
  const inertia = cls.mass * cls.gyration ** 2; // about the centre of mass, which is at x = 0
  const omega = 2 * Math.PI * cls.suspensionHz;
  const stiffness = (x: number) => (omega * omega) / (1 / cls.mass + 1 / wheelMass + (x * x) / inertia);
  const weight = cls.mass * Math.abs(gravity);
  const rear = (weight * Math.max(0, xf)) / (xf - xr);
  const front = (weight * Math.max(0, -xr)) / (xf - xr);
  return [rear / stiffness(xr), front / stiffness(xf)];
}

/** The top of a car's wheel arch, in chassis coordinates (y down). */
export function archTop(def: CarBodyDef, wheel: { x: number; y: number }): number {
  const path = def.style.arch?.path;
  return wheel.y + (path ? Math.min(...path.map((p) => p[1])) : -def.archRadius);
}

/**
 * How far a car's wheel can rise above where it's drawn (m): until its tyre's top meets the top of its arch, where a
 * bump stop holds it, as on a real car. The springs alone let a hard landing push a wheel half a metre up into the body.
 */
export function bumpTravel(def: CarBodyDef, wheel: { x: number; y: number }): number {
  return wheel.y - def.wheelRadius - archTop(def, wheel);
}

/** Builds the vehicle in the world, standing with its wheels just above the ground at x. */
export function createRig(world: World, cls: CarClass, def: VehicleBody, x: number, groundY: number): Rig {
  const spawnY = groundY - (def.wheelRear.y + def.wheelRadius) - 0.03;

  const chassis = world.createBody({ type: 'dynamic', position: new Vec2(x, spawnY), angularDamping: 0.1 });
  for (const part of def.hull) {
    chassis.createFixture({
      shape: new Polygon(part.points.map(([px, py]) => new Vec2(px, py))),
      density: 1,
      friction: 0.45,
      restitution: 0.05,
      userData: part.kind,
    });
  }
  if (def.kind === 'car') {
    // Bump stops: a wheel's shape on the body where the wheel is at the top of its arch. A landing that would push a
    // wheel further up puts the body down on its stop instead. (A rope from the body to the wheel can't do it: one
    // light wheel can't stop a body twenty times heavier in time, and a big landing pulled it straight through.) A stop
    // hitting the road hard damages the car (RaceScene's STOP_HIT), as the body hitting it did before.
    for (const w of [def.wheelRear, def.wheelFront]) {
      chassis.createFixture({
        shape: new Circle(new Vec2(w.x, w.y - bumpTravel(def, w)), def.wheelRadius),
        density: 0,
        friction: 0,
        restitution: 0,
        userData: 'stop',
      });
    }
  }
  // Set mass explicitly so classes can tune weight, balance and how easily they flip.
  const com = new Vec2(0, cls.comY);
  chassis.setMassData({ mass: cls.mass, center: com, I: cls.mass * (cls.gyration ** 2 + com.lengthSquared()) });

  const wheel = (p: { x: number; y: number }, tag: 'rear' | 'front') => {
    const b = world.createBody({ type: 'dynamic', position: new Vec2(x + p.x, spawnY + p.y) });
    b.createFixture({
      shape: new Circle(def.wheelRadius),
      density: cls.wheelDensity,
      friction: cls.grip,
      restitution: 0.06,
      userData: tag,
    });
    return b;
  };
  const wheelRear = wheel(def.wheelRear, 'rear');
  const wheelFront = wheel(def.wheelFront, 'front');

  const preload = springPreload(cls, def, world.getGravity().y);
  const joint = (w: Body, at: { x: number; y: number }, axis: Vec2, squeeze: number) => {
    // The spring is free `squeeze` further along its axis than the wheel is drawn, so the car's weight brings it back.
    const j = world.createJoint(
      new WheelJoint({
        bodyA: chassis,
        bodyB: w,
        localAnchorA: new Vec2(at.x + axis.x * squeeze, at.y + axis.y * squeeze),
        localAnchorB: new Vec2(0, 0),
        localAxisA: axis,
        enableMotor: true,
        maxMotorTorque: 0,
        motorSpeed: 0,
        frequencyHz: cls.suspensionHz,
        dampingRatio: cls.suspensionDamping,
      }),
    );
    if (!j) throw new Error('Could not create wheel joint');
    if (squeeze > 0) {
      // And a rope from above stops the wheel dropping further than a real damper would let it.
      world.createJoint(
        new RopeJoint({
          bodyA: chassis,
          bodyB: w,
          localAnchorA: new Vec2(at.x - axis.x * ROPE, at.y - axis.y * ROPE),
          localAnchorB: new Vec2(0, 0),
          maxLength: ROPE + Math.min(DROOP, squeeze),
        }),
      );
    }
    return j;
  };
  const jointRear = joint(wheelRear, def.wheelRear, new Vec2(0, 1), preload[0]);
  // A bike's front wheel moves along its raked fork.
  const fk = def.kind === 'bike' ? forkGeometry(def) : null;
  const jointFront = joint(wheelFront, def.wheelFront, fk ? new Vec2(fk.ux, fk.uy) : new Vec2(0, 1), preload[1]);

  return { chassis, wheelRear, wheelFront, jointRear, jointFront };
}
