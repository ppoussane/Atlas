import Phaser from 'phaser';
import { Vec2, type Body, type WheelJoint, type World } from 'planck';
import { PPM } from '../../config';
import { ORIGINS } from '../art/textures';
import { forkGeometry, swingarmGeometry } from './bikeDraw';
import { makeCarTextures } from './carArt';
import type { CarBodyDef, CarClass, VehicleBody } from './carData';
import { GEAR_RATIOS, Gearbox } from './gearbox';
import { archTop, createRig } from './rig';

export type CarPart = 'body' | 'cabin' | 'rear' | 'front';

/**
 * Motorcycle electronics, as on real modern bikes: once the front wheel is up, the power fades out between these
 * angles (radians of nose-up against the road), and sooner while the nose is still rising.
 */
const WHEELIE_FROM = 0.3;
const WHEELIE_CUT = 0.72;
/**
 * In the air a rider leans the bike into a steady turn (radians per second) and holds it still when nothing is
 * pressed. A light bike pushed as hard as a car would spin out of reach; this way the upgrades only make it answer sooner.
 */
const BIKE_SPIN = 3.2;

/** An angle as -180..180 degrees (in radians), whatever number of full turns it has gone through. */
export const wrapAngle = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Pose {
  x: number;
  y: number;
  a: number;
}

/**
 * The car (or motorcycle): a chassis and two wheels joined by sprung wheel joints (real suspension), with motors
 * on both wheels (all-wheel drive split). A bike's front wheel slides along its fork; its swingarm and lower fork
 * tubes are separate sprites that follow the wheels.
 */
export class Car {
  readonly chassis: Body;
  readonly wheelRear: Body;
  readonly wheelFront: Body;
  private readonly jointRear: WheelJoint;
  private readonly jointFront: WheelJoint;

  private readonly under: Phaser.GameObjects.Image | null;
  private readonly body: Phaser.GameObjects.Image;
  private readonly wheels: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private readonly swingarm: { img: Phaser.GameObjects.Image; len: number } | null = null;
  private readonly fork: Phaser.GameObjects.Image | null = null;
  /**
   * Strips over a car's wheel arches, put in the stencil buffer while the wheels are drawn and taken out again
   * before the body: nothing of a wheel shows above the top of its arch. A hard landing pushes the front wheels
   * further up than the room under a low bonnet, and they showed on top of the car. The body hides the rest of
   * a wheel that rises into it. WebGL only (Canvas has no stencil); motorcycles have no arches.
   */
  private readonly archClip: { add: Phaser.GameObjects.Stencil; remove: Phaser.GameObjects.Stencil } | null = null;
  private readonly prev: [Pose, Pose, Pose] = [
    { x: 0, y: 0, a: 0 },
    { x: 0, y: 0, a: 0 },
    { x: 0, y: 0, a: 0 },
  ];

  /** Ground contacts per car part, kept up to date by the scene's contact listener. */
  readonly contacts: Record<CarPart, number> = { body: 0, cabin: 0, rear: 0, front: 0 };
  readonly gearbox: Gearbox;
  throttle = 0; // smoothed 0..1, drives the engine sound and fuel use
  gearLabel = 'N';
  forwardSpeed = 0;

  constructor(
    scene: Phaser.Scene,
    private readonly world: World,
    layer: Phaser.GameObjects.Layer,
    readonly cls: CarClass,
    readonly def: VehicleBody,
    x: number,
    groundY: number,
    texScale: number,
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

    const tex = makeCarTextures(scene, def, texScale);
    const s = 1 / texScale;
    const img = (key: string) => {
      const o = ORIGINS[key];
      const im = scene.add.image(0, 0, key).setOrigin(o.x, o.y).setScale(s);
      layer.add(im);
      return im;
    };
    this.under = tex.under ? img(tex.under) : null;
    if (def.kind === 'car' && scene.renderer.type === Phaser.WEBGL) {
      this.archClip = Car.archClip(scene, def);
      layer.add(this.archClip.add);
    }
    this.wheels = [img(tex.wheel), img(tex.wheel)];
    if (this.archClip) layer.add(this.archClip.remove);
    if (def.kind === 'bike' && tex.swingarm && tex.fork) {
      this.swingarm = { img: img(tex.swingarm), len: swingarmGeometry(def).len };
      this.fork = img(tex.fork);
    }
    this.body = img(tex.body);

    this.savePose();
    this.render(1);
  }

  private static archClip(scene: Phaser.Scene, def: CarBodyDef): { add: Phaser.GameObjects.Stencil; remove: Phaser.GameObjects.Stencil } {
    const tall = 3; // m: further than any wheel can rise
    const wide = (def.wheelRadius + 0.1) * 2;
    // Two stencils with the same strips: a StencilReference would do for the second, but a Layer can't hold one
    // (Phaser 4.2's Layer sets the alpha of each child, and a StencilReference has none).
    const stencil = (stencilLayerMode: 'addLayer' | 'subtractLayer') => {
      const strips = [def.wheelRear, def.wheelFront].map(
        (w) => new Phaser.GameObjects.Rectangle(scene, w.x * PPM, (archTop(def, w) - tall / 2) * PPM, wide * PPM, tall * PPM, 0xffffff),
      );
      return new Phaser.GameObjects.Stencil(scene, 0, 0, strips, { stencilCompositeCheck: false, stencilLayerMode });
    };
    return { add: stencil('addLayer'), remove: stencil('subtractLayer') };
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
    return c.rear + c.front + c.body + c.cabin === 0;
  }

  get wheelsDown(): number {
    return (this.contacts.rear > 0 ? 1 : 0) + (this.contacts.front > 0 ? 1 : 0);
  }

  get rpm(): number {
    return this.gearbox.rpm;
  }

  /**
   * Applies driver input for one physics step.
   * `held` = waiting at the start lights: the engine revs but the wheels stay braked.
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
    const stopped = Math.abs(forward) < 0.4;
    const reversing = !held && brake && canDrive && forward <= 1.2;

    let throttleIn = 0;
    if (held) throttleIn = gas ? 1 : 0;
    else if (gas && canDrive) throttleIn = 1;
    else if (reversing) throttleIn = 0.6;
    this.throttle += (throttleIn - this.throttle) * (1 - Math.exp(-dt * 8));

    const driven = cls.rearShare >= 0.5 ? this.wheelRear : this.wheelFront;
    const dv = driven.getLinearVelocity();
    gearbox.update(dt, {
      wheelOmega: driven.getAngularVelocity(),
      groundOmega: (dv.x * Math.cos(ground) + dv.y * Math.sin(ground)) / r,
      throttle: this.throttle,
      airborne,
      uphill: !airborne && a < -0.2,
      stopped,
      reverse: reversing,
      freeRev: held,
    });
    this.gearLabel = held ? 'N' : gearbox.label(stopped, throttleIn);

    let speed = 0;
    let torque = cls.rollResist * 2;
    let split = 0.5;
    if (held) {
      torque = cls.brakeTorque; // wait at the lights
    } else if (gas && canDrive) {
      speed = gearbox.maxWheelSpeed();
      torque = cls.torque * gearbox.torqueFactor() * this.wheelieControl(wrapAngle(a - ground), airborne);
      split = cls.rearShare;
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

    // Tilt control in the air: gas leans back, brake leans forward.
    if (airborne && canDrive && !held) {
      const dir = gas ? -1 : brake ? 1 : 0;
      if (this.def.kind === 'bike') {
        const err = dir * BIKE_SPIN - this.chassis.getAngularVelocity();
        const push = err * this.chassis.getInertia() * 8;
        this.chassis.applyTorque(Math.max(-cls.airTorque, Math.min(cls.airTorque, push)), true);
      } else if (dir !== 0) {
        this.chassis.applyTorque(dir * cls.airTorque, true);
      }
    }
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

  /** Remembers the current pose, before the next physics step. */
  savePose(): void {
    const bodies = [this.chassis, this.wheelRear, this.wheelFront];
    for (let i = 0; i < 3; i++) {
      const p = bodies[i].getPosition();
      this.prev[i].x = p.x;
      this.prev[i].y = p.y;
      this.prev[i].a = bodies[i].getAngle();
    }
  }

  /** Draws the car between the previous and current physics pose. */
  render(alpha: number): void {
    const bodies = [this.chassis, this.wheelRear, this.wheelFront];
    const sprites = [this.body, this.wheels[0], this.wheels[1]];
    for (let i = 0; i < 3; i++) {
      const p = bodies[i].getPosition();
      const q = this.prev[i];
      const x = (q.x + (p.x - q.x) * alpha) * PPM;
      const y = (q.y + (p.y - q.y) * alpha) * PPM;
      const a = q.a + (bodies[i].getAngle() - q.a) * alpha;
      sprites[i].setPosition(x, y).setRotation(a);
      if (i === 0) {
        this.under?.setPosition(x, y).setRotation(a);
        this.archClip?.add.setPosition(x, y).setRotation(a);
        this.archClip?.remove.setPosition(x, y).setRotation(a);
      }
    }
    if (this.def.kind === 'bike' && this.swingarm && this.fork) {
      // The swingarm reaches from its pivot on the frame to the rear axle; the lower fork rides on the front axle.
      const [px, py] = this.def.pivot;
      const ca = this.body.rotation;
      const cos = Math.cos(ca);
      const sin = Math.sin(ca);
      const pivotX = this.body.x + (px * cos - py * sin) * PPM;
      const pivotY = this.body.y + (px * sin + py * cos) * PPM;
      const rw = this.wheels[0];
      const dx = rw.x - pivotX;
      const dy = rw.y - pivotY;
      const arm = this.swingarm;
      arm.img.setPosition(pivotX, pivotY).setRotation(Math.atan2(dy, dx));
      arm.img.scaleX = (arm.img.scaleY * Math.hypot(dx, dy)) / (arm.len * PPM);
      const fk = forkGeometry(this.def);
      this.fork.setPosition(this.wheels[1].x, this.wheels[1].y).setRotation(ca + Math.atan2(-fk.ux, fk.uy));
    }
  }

  /** Moves the car, standing still, so its rear wheel touches the ground at x (development tool). */
  teleport(x: number, groundY: number): void {
    const p = this.chassis.getPosition();
    const dx = x - p.x;
    const dy = groundY - (this.def.wheelRear.y + this.def.wheelRadius) - 0.05 - p.y;
    for (const b of [this.chassis, this.wheelRear, this.wheelFront]) {
      const q = b.getPosition();
      b.setTransform(new Vec2(q.x + dx, q.y + dy), b === this.chassis ? 0 : b.getAngle());
      b.setLinearVelocity(new Vec2(0, 0));
      b.setAngularVelocity(0);
    }
    this.savePose();
  }

  /** World position (meters) of a point given in chassis coordinates. */
  worldPoint(x: number, y: number): Vec2 {
    return this.chassis.getWorldPoint(new Vec2(x, y));
  }

  /** Chassis-local coordinates of a world point. */
  localPoint(x: number, y: number): Vec2 {
    return this.chassis.getLocalPoint(new Vec2(x, y));
  }

  private get sprites(): Phaser.GameObjects.Image[] {
    const list = [this.body, ...this.wheels];
    if (this.under) list.push(this.under);
    if (this.swingarm) list.push(this.swingarm.img);
    if (this.fork) list.push(this.fork);
    return list;
  }

  setVisible(v: boolean): void {
    for (const s of this.sprites) s.setVisible(v);
    this.archClip?.add.setVisible(v);
    this.archClip?.remove.setVisible(v);
  }

  destroy(): void {
    this.world.destroyBody(this.wheelRear);
    this.world.destroyBody(this.wheelFront);
    this.world.destroyBody(this.chassis);
    for (const s of this.sprites) s.destroy();
    this.archClip?.remove.destroy();
    this.archClip?.add.destroy();
  }
}
