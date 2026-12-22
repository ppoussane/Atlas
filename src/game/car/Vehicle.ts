import { Vec2, type Body, type Contact, type WheelJoint, type World } from 'planck';
import type { CarClass, VehicleBody } from './carData';
import { GEAR_RATIOS, Gearbox } from './gearbox';
import { createRig } from './rig';

// A vehicle as it's driven: its physics, without any drawing (Car.ts draws it), so tests can drive it too.

/** A vehicle's parts that touch the ground: its body and roof (a bike's rider), its wheels, and a car's bump stops (rig.ts). */
export type CarPart = 'body' | 'cabin' | 'rear' | 'front' | 'stop';

/**
 * Motorcycle electronics, as on real modern bikes: once the front wheel is up, the power fades out between these
 * angles (radians of nose-up against the road), and sooner while the nose is still rising.
 */
const WHEELIE_FROM = 0.1;
const WHEELIE_CUT = 0.5;
/**
 * A motorcycle's gas comes in gently, however strong its engine: at first the bike speeds up by GAS_SOFT m/s² at most
 * (and gets what a climb takes on top), then by GAS_RISE more for every second the gas is held. That's more than any
 * tyre can take by GAS_FULL seconds. With all the power at once a touch of the gas made it rear up. Let go, the gas is
 * back to gentle GAS_FORGET times as fast.
 */
const GAS_SOFT = 3;
const GAS_RISE = 10;
const GAS_FULL = 1.5;
const GAS_FORGET = 4;
/**
 * A rider's balance: with one wheel off the road they bring the bike back down onto both, by RIGHTING (rad/s²) for each
 * radian it's off the road's angle and STEADYING against each rad/s it turns, up to RIGHTING_MAX. From LOST_FROM radians
 * on it slips out of their hands, and at LOST it's gone: a bad enough landing still throws them off.
 */
const RIGHTING = 30;
const STEADYING = 6;
const RIGHTING_MAX = 20;
const LOST_FROM = 1;
const LOST = 1.5;
/**
 * In the air a rider leans the bike into a turn of up to BIKE_SPIN (radians per second); upgrades only make it answer
 * sooner. A pedal that brings the bike back level with the road (to within LEVEL) gets all of that at once. One that
 * tips it further starts gently: with `from` of it, all of it `rise` seconds after the first `wait`. A pedal held since
 * before the bike left the road was for driving, not for a flip, and starts more gently still. With neither pressed,
 * the rider brings the bike level with the road below, turning by LEVELLING rad/s for each radian, up to LEVEL_SPIN.
 */
const BIKE_SPIN = 3.6;
const LEAN = { pressed: { from: 0.2, wait: 0.1, rise: 0.6 }, held: { from: 0.1, wait: 1, rise: 0.6 } };
const LEVEL = 0.1;
const LEVELLING = 3;
const LEVEL_SPIN = 1.2;

/**
 * Crawling out. A vehicle can come to a stop where its tyres can't take it on: nose first into the far side of a deep
 * dip, or on a climb too steep for them in the rain. With the gas held down there for STUCK_TIME seconds, going
 * slower than STUCK_SPEED (m/s), on the ground and upright, it gets a push on at CRAWL_SPEED until it goes faster than
 * that by itself (over the top, or onto road it can climb) or the gas comes up. Crawling burns fuel at full throttle,
 * so taking a hard climb with a run-up still pays.
 */
const STUCK_SPEED = 0.6;
const STUCK_TIME = 1;
const CRAWL_SPEED = 2.5;
/**
 * The push is a speed control: so much acceleration (m/s²) per m/s short of CRAWL_SPEED, plus a part that builds up
 * by CRAWL_BUILD a second for each m/s short and eases off at CRAWL_EASE a second once it's going faster. At most
 * CRAWL_MAX g.
 */
const CRAWL_GAIN = 4;
const CRAWL_BUILD = 8;
const CRAWL_EASE = 5;
const CRAWL_MAX = 1.5;
/** The push stops once the vehicle has gone CRAWL_FREE m/s faster than a crawl without it (or been in the air) for CRAWL_DONE s. */
const CRAWL_FREE = 1.5;
const CRAWL_DONE = 0.5;

/**
 * Taking off (game/takeoff.ts has the rules). At the start lights the driven wheel can spin on the spot while the other
 * one's brake holds the vehicle: its tread runs at SPIN_SPEED (m/s) with SPIN_GRIP of the tyre's grip, turned by
 * SPIN_TORQUE of the engine's. On green it shoots off for up to TAKEOFF_TIME seconds with its driven wheels still
 * spinning, down to SPIN_END by then, on TAKEOFF_TORQUE times the engine's torque; it's over early once the vehicle goes
 * nearly as fast as its wheels.
 */
const SPIN_SPEED = 16;
const SPIN_END = 11;
const SPIN_GRIP = 0.3;
const SPIN_TORQUE = 0.5;
const TAKEOFF_TIME = 0.9;
const TAKEOFF_TORQUE = 1.6;
/**
 * Spinning tyres alone hardly beat a normal start where only one axle drives, so there's a push on top, for each unit of
 * tyre grip (m/s²). All of it together makes a second's worth of driving about 3 m/s faster than a normal start, for
 * every vehicle and with any upgrades. A motorcycle gets more of its kick from the push and less from its tyre, which
 * would lift the front wheel right over the rider.
 */
const TAKEOFF_PUSH = { car: 3, bike: 5 };
const TAKEOFF_GRIP = { car: 1, bike: 0.8 };

/** An angle as -180..180 degrees (in radians), whatever number of full turns it has gone through. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

const partOf = (u: unknown): CarPart | null => (u === 'body' || u === 'cabin' || u === 'rear' || u === 'front' || u === 'stop' ? u : null);

/** The vehicle's part in a contact between it and the ground, or null for any other contact. */
export function groundPart(c: Contact): CarPart | null {
  const a = c.getFixtureA().getUserData();
  const b = c.getFixtureB().getUserData();
  if (a === 'ground') return partOf(b);
  if (b === 'ground') return partOf(a);
  return null;
}

/**
 * A car (or motorcycle): a chassis and two wheels joined by sprung wheel joints (real suspension), with motors on
 * both wheels (all-wheel drive split).
 */
export class Vehicle {
  readonly chassis: Body;
  readonly wheelRear: Body;
  readonly wheelFront: Body;
  private readonly jointRear: WheelJoint;
  private readonly jointFront: WheelJoint;

  /** Ground contacts per part, kept up to date by whoever runs the world (the scene's contact listener). */
  readonly contacts: Record<CarPart, number> = { body: 0, cabin: 0, rear: 0, front: 0, stop: 0 };
  readonly gearbox: Gearbox;
  throttle = 0; // smoothed 0..1, drives the engine sound and fuel use
  gearLabel = 'N';
  forwardSpeed = 0;
  /** Being pushed out of a place it got stuck in (see STUCK_TIME). */
  crawling = false;
  private stuckTime = 0;
  private crawlPush = 0;
  private crawlFree = 0;
  /** Seconds a motorcycle's gas has been down, up to GAS_FULL. */
  private gasTime = 0;
  /** The pedal a motorcycle's rider leans with (see LEAN): -1 the gas, 1 the rear one; for how long, and since before the jump or not. */
  private lean: -1 | 0 | 1 = 0;
  private leanTime = 0;
  private leanHeld = false;
  /** Waiting at the start lights with the driven wheel spinning on the spot (see TAKEOFF_TIME). */
  burnout = false;
  /** Seconds of a take-off still to go (0: none). */
  private takeOffLeft = 0;

  constructor(
    protected readonly world: World,
    readonly cls: CarClass,
    readonly def: VehicleBody,
    x: number,
    groundY: number,
  ) {
    const rig = createRig(world, cls, def, x, groundY);
    this.chassis = rig.chassis;
    this.wheelRear = rig.wheelRear;
    this.wheelFront = rig.wheelFront;
    this.jointRear = rig.jointRear;
    this.jointFront = rig.jointFront;

    this.gearbox = new Gearbox({
      ratios: cls.gears ?? GEAR_RATIOS,
      idle: cls.idleRpm,
      redline: cls.redline,
      topSpeed: cls.topSpeed,
      wheelRadius: def.wheelRadius,
      shiftTime: cls.shiftTime,
    });
  }

  get position(): Vec2 {
    return this.chassis.getPosition();
  }

  get angle(): number {
    return this.chassis.getAngle();
  }

  /** Speed along the ground direction (m/s). */
  get speed(): number {
    return this.chassis.getLinearVelocity().x;
  }

  get airborne(): boolean {
    const c = this.contacts;
    return c.rear + c.front + c.body + c.cabin + c.stop === 0;
  }

  get wheelsDown(): number {
    return (this.contacts.rear > 0 ? 1 : 0) + (this.contacts.front > 0 ? 1 : 0);
  }

  get rpm(): number {
    return this.gearbox.rpm;
  }

  /** Shooting off the line with the wheels spinning (see TAKEOFF_TIME). */
  get takingOff(): boolean {
    return this.takeOffLeft > 0;
  }

  /** All of it, wheels and rider too. */
  private get mass(): number {
    return this.chassis.getMass() + this.wheelRear.getMass() + this.wheelFront.getMass();
  }

  /** The wheel the gearbox follows: the one that gets most of the power. */
  private get rearDriven(): boolean {
    return this.cls.rearShare >= 0.5;
  }

  /** How hard a wheel spins on the road in a burnout or a take-off (0..1), for its smoke and squeal. */
  wheelspin(wheel: 'rear' | 'front'): number {
    if ((!this.burnout && !this.takingOff) || this.contacts[wheel] === 0) return 0;
    const w = wheel === 'rear' ? this.wheelRear : this.wheelFront;
    const slip = w.getAngularVelocity() * this.def.wheelRadius - this.speed;
    return Math.max(0, Math.min(1, slip / SPIN_SPEED));
  }

  /**
   * Applies driver input for one physics step.
   * `held` = waiting at the start lights: the engine revs but the wheels stay braked (all but the driven one in a
   * burnout).
   * `ground` = the road's angle under the rear wheel (radians, same sense as the chassis angle: uphill is negative).
   */
  drive(gas: boolean, brake: boolean, canDrive: boolean, dt: number, held = false, ground = 0): void {
    const { cls, gearbox } = this;
    const r = this.def.wheelRadius;
    const v = this.chassis.getLinearVelocity();
    const a = wrapAngle(this.chassis.getAngle()); // the physics angle keeps counting through flips
    const forward = v.x * Math.cos(a) + v.y * Math.sin(a);
    this.forwardSpeed = forward;
    const airborne = this.airborne;
    const bike = this.def.kind === 'bike';
    const pitch = wrapAngle(a - ground);
    const stopped = Math.abs(forward) < 0.4;
    const reversing = !held && brake && !gas && canDrive && forward <= 1.2; // with both pedals down, the gas wins

    let throttleIn = 0;
    if (held) throttleIn = gas ? 1 : 0;
    else if (gas && canDrive) throttleIn = 1;
    else if (reversing) throttleIn = 0.6;
    this.throttle += (throttleIn - this.throttle) * (1 - Math.exp(-dt * 8));

    const driven = this.rearDriven ? this.wheelRear : this.wheelFront;
    const dv = driven.getLinearVelocity();
    const burnout = held && this.burnout;
    if (this.takeOffLeft > 0) this.takeOffStep(gas && canDrive && !held, forward, dt);
    this.setGrip(driven, burnout ? SPIN_GRIP : this.takingOff ? TAKEOFF_GRIP[this.def.kind] : 1);
    gearbox.update(dt, {
      wheelOmega: driven.getAngularVelocity(),
      groundOmega: (dv.x * Math.cos(ground) + dv.y * Math.sin(ground)) / r,
      throttle: this.throttle,
      airborne,
      uphill: !airborne && a < -0.2,
      stopped,
      reverse: reversing,
      freeRev: held,
      hold: this.takingOff,
    });
    this.gearLabel = burnout ? '1' : held ? 'N' : gearbox.label(stopped, throttleIn);

    let speed = 0;
    let torque = cls.rollResist * 2;
    let split = 0.5;
    if (held) {
      torque = cls.brakeTorque; // wait at the lights
    } else if (gas && canDrive) {
      speed = gearbox.maxWheelSpeed();
      torque = cls.torque * gearbox.torqueFactor() * this.wheelieControl(pitch, airborne);
      split = cls.rearShare;
      if (bike && !this.takingOff) torque = Math.min(torque, this.gentleTorque(ground));
      if (this.takingOff) {
        speed = Math.max(speed, this.treadSpeed / r);
        torque *= TAKEOFF_TORQUE;
        if (!airborne) this.push(cls.grip * TAKEOFF_PUSH[this.def.kind]);
      }
    } else if (brake) {
      // A motorcycle brakes and backs up with its rear wheel only: the front wheel would lock on landing (the same
      // pedal leans the bike forward in the air) and throw the rider over the bars.
      if (this.def.kind === 'bike') split = 1;
      if (forward > 1.2) {
        torque = cls.brakeTorque; // motor speed 0 = brakes
      } else if (canDrive) {
        speed = -cls.reverseSpeed / r;
        torque = cls.torque * 0.6;
      } else {
        torque = cls.brakeTorque * 0.5;
      }
    }
    this.jointRear.setMotorSpeed(speed);
    this.jointFront.setMotorSpeed(speed);
    this.jointRear.setMaxMotorTorque(torque * split);
    this.jointFront.setMaxMotorTorque(torque * (1 - split));
    if (burnout) {
      const spinning = this.rearDriven ? this.jointRear : this.jointFront;
      spinning.setMotorSpeed(SPIN_SPEED / r);
      spinning.setMaxMotorTorque(cls.torque * SPIN_TORQUE);
    }

    this.crawlOut(gas && canDrive && !held, forward, airborne, Math.cos(a - ground) > 0.5, dt);

    // Tilt control in the air: gas leans back, brake leans forward.
    const dir = gas ? -1 : brake ? 1 : 0;
    if (bike) this.ride(dir, pitch, airborne, canDrive && !held, dt);
    else if (airborne && canDrive && !held && dir !== 0) this.chassis.applyTorque(dir * cls.airTorque, true);
    this.gasTime = gas && canDrive && !held ? Math.min(GAS_FULL, this.gasTime + dt) : Math.max(0, this.gasTime - dt * GAS_FORGET);
  }

  /** Green, after a burnout: off the line with the wheels still spinning. */
  takeOff(): void {
    this.takeOffLeft = TAKEOFF_TIME;
  }

  /** How fast the driven wheels' tread runs at this point of a take-off (m/s). */
  private get treadSpeed(): number {
    return SPIN_END + (SPIN_SPEED - SPIN_END) * (this.takeOffLeft / TAKEOFF_TIME);
  }

  private takeOffStep(gas: boolean, forward: number, dt: number): void {
    this.takeOffLeft -= dt;
    if (gas && this.takeOffLeft > 0 && forward < this.treadSpeed * 0.92) return;
    this.takeOffLeft = 0;
    this.gearbox.catchUp(forward / this.def.wheelRadius);
  }

  /** A tyre with this share of its grip, on what it touches already as well. */
  private setGrip(wheel: Body, share: number): void {
    const tyre = wheel.getFixtureList();
    // The friction between two surfaces is the square root of both of theirs multiplied.
    const friction = this.cls.grip * share * share;
    if (!tyre || tyre.getFriction() === friction) return;
    tyre.setFriction(friction);
    for (let c = wheel.getContactList(); c; c = c.next) c.contact.resetFriction();
  }

  /** Pushes the vehicle forward (m/s²), at its centre so that it doesn't tip. */
  private push(accel: number): void {
    const a = this.chassis.getAngle();
    const force = this.mass * accel;
    this.chassis.applyForceToCenter(new Vec2(Math.cos(a) * force, Math.sin(a) * force), true);
  }

  /** Pushes a vehicle that's stuck on with the gas down (see STUCK_TIME). */
  private crawlOut(gas: boolean, forward: number, airborne: boolean, upright: boolean, dt: number): void {
    this.stuckTime = gas && upright && !airborne && forward < STUCK_SPEED ? this.stuckTime + dt : 0;
    if (!this.crawling && this.stuckTime >= STUCK_TIME) {
      this.crawling = true;
      this.crawlPush = 0;
      this.crawlFree = 0;
    }
    if (!this.crawling) return;
    const short = CRAWL_SPEED - forward;
    const most = CRAWL_MAX * this.world.getGravity().length();
    // Breaking free of whatever held it, the vehicle shoots off: the push eases off then instead of carrying it on.
    this.crawlPush = short > 0 ? Math.min(most, this.crawlPush + CRAWL_BUILD * short * dt) : this.crawlPush * Math.exp(-CRAWL_EASE * dt);
    const accel = Math.max(0, Math.min(most, CRAWL_GAIN * short + this.crawlPush));
    this.crawlFree = (accel === 0 && short < -CRAWL_FREE) || airborne ? this.crawlFree + dt : 0;
    if (!gas || !upright || this.crawlFree > CRAWL_DONE) {
      this.crawling = false;
      return;
    }
    if (!airborne) this.push(accel);
  }

  /** The most torque a motorcycle's gas gives after this long, on a road at this angle (see GAS_SOFT). */
  private gentleTorque(ground: number): number {
    const climb = Math.max(0, -Math.sin(ground)) * this.world.getGravity().length();
    return (GAS_SOFT + GAS_RISE * this.gasTime + climb) * this.mass * this.def.wheelRadius;
  }

  /**
   * What a motorcycle's rider does with their weight for one step: keeps the balance on one wheel (see RIGHTING), and
   * leans the bike round in the air (see BIKE_SPIN). `dir` is the pedal: -1 the gas (back), 1 the rear one (forward);
   * `pitch` the bike's angle against the road's.
   */
  private ride(dir: -1 | 0 | 1, pitch: number, airborne: boolean, able: boolean, dt: number): void {
    const { chassis, contacts, cls } = this;
    const turning = chassis.getAngularVelocity();
    if (!airborne) {
      this.lean = dir;
      this.leanTime = 0;
      this.leanHeld = true;
      if (!able || contacts.rear > 0 === contacts.front > 0) return;
      const hold = Math.max(0, Math.min(1, (LOST - Math.abs(pitch)) / (LOST - LOST_FROM)));
      const accel = Math.max(-RIGHTING_MAX, Math.min(RIGHTING_MAX, -RIGHTING * pitch - STEADYING * turning));
      chassis.applyTorque(accel * hold * chassis.getInertia(), true);
      return;
    }
    if (dir !== this.lean) {
      this.lean = dir;
      this.leanTime = 0;
      this.leanHeld = false;
    }
    if (!able) return;
    let spin = -LEVELLING * pitch;
    if (dir === 0) spin = Math.max(-LEVEL_SPIN, Math.min(LEVEL_SPIN, spin));
    else if (pitch * dir < -LEVEL) {
      this.leanTime = 0;
      spin = dir * BIKE_SPIN;
    } else {
      this.leanTime += dt;
      const { from, wait, rise } = this.leanHeld ? LEAN.held : LEAN.pressed;
      spin = dir * BIKE_SPIN * (from + (1 - from) * Math.max(0, Math.min(1, (this.leanTime - wait) / rise)));
    }
    const push = (spin - turning) * chassis.getInertia() * 8;
    chassis.applyTorque(Math.max(-cls.airTorque, Math.min(cls.airTorque, push)), true);
  }

  /**
   * Share of the engine's power that reaches the road (0..1). Cars always get all of it; a motorcycle on its back
   * wheel gets less the higher its nose is against the road, and less again while the nose is still rising.
   */
  private wheelieControl(pitch: number, airborne: boolean): number {
    if (this.def.kind !== 'bike' || airborne || this.contacts.front > 0 || this.contacts.rear === 0) return 1;
    const rising = Math.max(0, -this.chassis.getAngularVelocity() - 1.2) * 0.12;
    const t = (-pitch - WHEELIE_FROM) / (WHEELIE_CUT - WHEELIE_FROM) + rising;
    return t <= 0 ? 1 : t >= 1 ? 0 : 1 - t * t * (3 - 2 * t);
  }

  /**
   * Puts the vehicle back on its wheels, standing still with its body at x and tilted with the road between its wheels
   * (`ground` is the road's y at x, y down; the wheels where they're drawn, just clear of it): carrying on a run that
   * ended upside down or wrecked (RaceScene).
   */
  placeOnRoad(x: number, ground: (x: number) => number): void {
    const { wheelRear: wr, wheelFront: wf, wheelRadius: r } = this.def;
    // A wheel's centre over the road at x: a radius from it, measured square to the road, and a little more.
    const centre = (at: number) => {
      const s = (ground(at + 0.25) - ground(at - 0.25)) / 0.5;
      return ground(at) - r * Math.sqrt(1 + s * s) - 0.03;
    };
    const dx = wf.x - wr.x;
    const dy = wf.y - wr.y;
    const rx = x + wr.x;
    const ry = centre(rx);
    // The tilt that puts the front wheel over the road as well (the front wheel's x depends on it: a few rounds do).
    let a = 0;
    for (let i = 0; i < 4; i++) {
      const fx = rx + dx * Math.cos(a) - dy * Math.sin(a);
      a = Math.atan2(centre(fx) - ry, fx - rx) - Math.atan2(dy, dx);
    }
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    this.chassis.setTransform(new Vec2(rx - (wr.x * cos - wr.y * sin), ry - (wr.x * sin + wr.y * cos)), a);
    this.wheelRear.setTransform(this.chassis.getWorldPoint(new Vec2(wr.x, wr.y)), this.wheelRear.getAngle());
    this.wheelFront.setTransform(this.chassis.getWorldPoint(new Vec2(wf.x, wf.y)), this.wheelFront.getAngle());
    this.stop();
  }

  /** Stops the vehicle where it is: no speed or spin left, and no push or take-off going. */
  stop(): void {
    for (const b of [this.chassis, this.wheelRear, this.wheelFront]) {
      b.setLinearVelocity(new Vec2(0, 0));
      b.setAngularVelocity(0);
      b.setAwake(true);
    }
    this.crawling = false;
    this.stuckTime = 0;
    this.crawlPush = 0;
    this.crawlFree = 0;
    this.takeOffLeft = 0;
    this.gasTime = 0;
  }

  /** World position (meters) of a point given in chassis coordinates. */
  worldPoint(x: number, y: number): Vec2 {
    return this.chassis.getWorldPoint(new Vec2(x, y));
  }

  /** Chassis-local coordinates of a world point. */
  localPoint(x: number, y: number): Vec2 {
    return this.chassis.getLocalPoint(new Vec2(x, y));
  }

  destroy(): void {
    this.world.destroyBody(this.wheelRear);
    this.world.destroyBody(this.wheelFront);
    this.world.destroyBody(this.chassis);
  }
}
