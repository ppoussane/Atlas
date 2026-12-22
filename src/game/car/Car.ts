import Phaser from 'phaser';
import type { World } from 'planck';
import { PPM } from '../../config';
import { ORIGINS } from '../art/textures';
import { forkGeometry, swingarmGeometry } from './bikeDraw';
import { makeCarTextures } from './carArt';
import type { CarBodyDef, CarClass, VehicleBody } from './carData';
import { archTop } from './rig';
import { Vehicle } from './Vehicle';

interface Pose {
  x: number;
  y: number;
  a: number;
}

/**
 * The car (or motorcycle) as it's seen: its physics (Vehicle) with sprites that follow it. A bike's front wheel
 * slides along its fork; its swingarm and lower fork tubes are separate sprites that follow the wheels.
 */
export class Car extends Vehicle {
  private readonly under: Phaser.GameObjects.Image | null;
  private readonly body: Phaser.GameObjects.Image;
  private readonly wheels: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  /** Over the wheels, as clear as they spin on the spot: the same ones blurred. */
  private readonly blurs: [Phaser.GameObjects.Image, Phaser.GameObjects.Image];
  private readonly swingarm: { img: Phaser.GameObjects.Image; len: number } | null = null;
  private readonly fork: Phaser.GameObjects.Image | null = null;
  /**
   * Strips over a car's wheel arches, put in the stencil buffer while the wheels are drawn and taken out again
   * before the body: nothing of a wheel shows above the top of its arch. The bump stops (rig.ts) hold the wheels
   * there, but a hard landing can still push one a centimetre or so further before the physics catches up. WebGL
   * only (Canvas has no stencil); motorcycles have no arches.
   */
  private readonly archClip: { add: Phaser.GameObjects.Stencil; remove: Phaser.GameObjects.Stencil } | null = null;
  private readonly prev: [Pose, Pose, Pose] = [
    { x: 0, y: 0, a: 0 },
    { x: 0, y: 0, a: 0 },
    { x: 0, y: 0, a: 0 },
  ];

  constructor(scene: Phaser.Scene, world: World, layer: Phaser.GameObjects.Layer, cls: CarClass, def: VehicleBody, x: number, groundY: number, texScale: number) {
    super(world, cls, def, x, groundY);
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
    this.blurs = [img(tex.spin), img(tex.spin)];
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
      } else {
        const blur = this.blurs[i - 1].setPosition(x, y).setRotation(a);
        blur.setAlpha(Math.min(1, this.wheelspin(i === 1 ? 'rear' : 'front') * 1.5));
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

  override placeOnRoad(x: number, ground: (x: number) => number): void {
    super.placeOnRoad(x, ground);
    this.savePose();
  }

  private get sprites(): Phaser.GameObjects.Image[] {
    const list = [this.body, ...this.wheels, ...this.blurs];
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

  override destroy(): void {
    super.destroy();
    for (const s of this.sprites) s.destroy();
    this.archClip?.remove.destroy();
    this.archClip?.add.destroy();
  }
}
