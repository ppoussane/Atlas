import { Box, Vec2, World } from 'planck';
import { describe, expect, it } from 'vitest';
import { CARS, type CarModel, type Path } from '../src/game/car/carData';
import { tracePath } from '../src/game/car/carDraw';
import { archTop, createRig, DROOP, type Rig } from '../src/game/car/rig';

const DT = 1 / 60;
/** Gravity in the game's places (12, the moon's 7), and players' levels set low (0.6x) or high (1.2x). */
const GRAVITIES = [12, 7, 12 * 0.6, 7 * 0.6, 12 * 1.2];
const cars = CARS.filter((c) => c.body.kind === 'car');

/** A flat road with its surface at y = 0 and the car standing on it (or `height` above it). */
function drive(m: CarModel, gravity: number, height = 0): { world: World; rig: Rig } {
  const world = new World({ gravity: new Vec2(0, gravity) });
  world.createBody({ type: 'static' }).createFixture({ shape: new Box(200, 1, new Vec2(0, 1)), friction: 1 });
  return { world, rig: createRig(world, m.cls, m.body, 0, -height) };
}

/** How far each wheel sits below where it's drawn on the body (m; negative = pushed up into the body). */
function drop(m: CarModel, rig: Rig): [number, number] {
  const at = (w: typeof rig.wheelRear, drawn: { y: number }) => rig.chassis.getLocalPoint(w.getPosition()).y - drawn.y;
  return [at(rig.wheelRear, m.body.wheelRear), at(rig.wheelFront, m.body.wheelFront)];
}

function run(world: World, secs: number, each?: () => void): void {
  for (let t = 0; t < secs; t += DT) {
    world.step(DT);
    each?.();
  }
}

describe('car suspension', () => {
  it('stands every car at its drawn height, in every gravity, with the wheels in the middle of their arches', () => {
    for (const m of cars) {
      for (const g of GRAVITIES) {
        const { world, rig } = drive(m, g);
        run(world, 4);
        const [rear, front] = drop(m, rig);
        expect(Math.abs(rear), `${m.cls.id} rear wheel in gravity ${g}`).toBeLessThan(0.01);
        expect(Math.abs(front), `${m.cls.id} front wheel in gravity ${g}`).toBeLessThan(0.01);
        expect(Math.abs(rig.chassis.getAngle()), m.cls.id).toBeLessThan(0.005);
      }
    }
  });

  it('lets the wheels hang at most a damper stretch below the body in the air', () => {
    for (const m of cars) {
      const { world, rig } = drive(m, 12, 30);
      let lowest = -Infinity;
      run(world, 1, () => (lowest = Math.max(lowest, ...drop(m, rig))));
      expect(lowest, m.cls.id).toBeLessThan(DROOP + 0.01);
      expect(lowest, m.cls.id).toBeGreaterThan(0.03); // they do drop: the springs push them out of the arches
    }
  });

  it('still lets a hard landing push the front wheels higher than their arches', () => {
    for (const m of cars) {
      if (m.body.kind !== 'car') continue;
      const body = m.body;
      const { world, rig } = drive(m, 12, 3);
      let highest = Infinity;
      run(world, 3, () => (highest = Math.min(highest, ...drop(m, rig))));
      // The tyre's top goes past its arch's top: why the game stops drawing wheels above their arches (Car.archClip).
      expect(body.wheelFront.y + highest - body.wheelRadius, m.cls.id).toBeLessThan(archTop(body, body.wheelFront));
    }
  });

  it('has body over each arch all the way across its wheel, so cutting the wheels off at the arch hides nothing else', () => {
    for (const m of cars) {
      if (m.body.kind !== 'car') continue;
      const body = m.body;
      const outline = drawnOutline(body.style.outline);
      for (const w of [body.wheelRear, body.wheelFront]) {
        for (let k = -10; k <= 10; k++) {
          const x = w.x + (body.wheelRadius * k) / 10;
          expect(topEdge(outline, x), `${m.cls.id} at x ${x.toFixed(2)}`).toBeLessThan(archTop(body, w));
        }
      }
    }
  });
});

/** The outline as the game draws it (curves through its smooth knots), as many short straight pieces. */
function drawnOutline(path: Path): [number, number][] {
  const pts: [number, number][] = [];
  const at = () => pts[pts.length - 1];
  const STEPS = 16;
  const ctx = {
    beginPath() {},
    closePath() {},
    moveTo: (x: number, y: number) => pts.push([x, y]),
    lineTo: (x: number, y: number) => pts.push([x, y]),
    bezierCurveTo(ax: number, ay: number, bx: number, by: number, x: number, y: number) {
      const [cx, cy] = at();
      for (let i = 1; i <= STEPS; i++) {
        const t = i / STEPS;
        const u = 1 - t;
        pts.push([u * u * u * cx + 3 * u * u * t * ax + 3 * u * t * t * bx + t * t * t * x, u * u * u * cy + 3 * u * u * t * ay + 3 * u * t * t * by + t * t * t * y]);
      }
    },
  };
  tracePath(ctx as unknown as CanvasRenderingContext2D, path);
  return pts;
}

/** The highest point (smallest y) of a closed outline at x. */
function topEdge(pts: [number, number][], x: number): number {
  let top = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[i];
    const [bx, by] = pts[(i + 1) % pts.length];
    if ((x - ax) * (x - bx) > 0 || ax === bx) continue;
    top = Math.min(top, ay + ((x - ax) / (bx - ax)) * (by - ay));
  }
  return top;
}
