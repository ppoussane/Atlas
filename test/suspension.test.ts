import { Box, Vec2, World } from 'planck';
import { describe, expect, it } from 'vitest';
import { CARS, type CarModel, type Path } from '../src/game/car/carData';
import { tracePath } from '../src/game/car/carDraw';
import { archTop, createRig, DROOP, type Rig } from '../src/game/car/rig';
import { applyUpgrades, MAX_LEVEL, NO_UPGRADES } from '../src/game/car/upgrades';

const DT = 1 / 60;
/** Gravity in the game's places (12, the moon's 7), and players' levels set low (0.6x) or high (1.2x). */
const GRAVITIES = [12, 7, 12 * 0.6, 7 * 0.6, 12 * 1.2];
const cars = CARS.filter((c) => c.body.kind === 'car');
/** Every car as it comes, and with its suspension upgraded all the way. */
const tuned = cars.flatMap((m) => [m, { ...m, cls: applyUpgrades(m.cls, { ...NO_UPGRADES, suspension: MAX_LEVEL }) }]);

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
    for (const m of tuned) {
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

  it('stiffens the springs a little with the suspension upgrade, so upgraded cars still bounce', () => {
    for (const [m, up] of cars.map((m, i) => [m, tuned[2 * i + 1]])) {
      expect(up.cls.suspensionHz, m.cls.id).toBeGreaterThan(m.cls.suspensionHz * 1.15);
      expect(up.cls.suspensionHz, m.cls.id).toBeLessThan(m.cls.suspensionHz * 1.25);
    }
  });

  it('never lets a landing push a tyre up past the top of its arch, however hard it lands', () => {
    for (const m of tuned) {
      if (m.body.kind !== 'car') continue;
      const body = m.body;
      for (const height of [0.3, 1, 3, 8, 15]) {
        const { world, rig } = drive(m, 12, height);
        const highest = [Infinity, Infinity];
        run(world, height < 5 ? 2 : 3, () => drop(m, rig).forEach((d, i) => (highest[i] = Math.min(highest[i], d))));
        // The bump stops hold the tyre's top at its arch's top, give or take the centimetre or two the physics lets them sink
        // into the road in a hard landing (and Car.archClip hides that).
        [body.wheelRear, body.wheelFront].forEach((w, i) => {
          expect(w.y + highest[i] - body.wheelRadius, `${m.cls.id} ${i ? 'front' : 'rear'} wheel from ${height} m`).toBeGreaterThan(archTop(body, w) - 0.02);
        });
      }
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
