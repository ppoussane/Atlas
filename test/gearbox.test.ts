import { describe, expect, it } from 'vitest';
import { GEAR_RATIOS, Gearbox, type GearboxInput } from '../src/game/car/gearbox';

const DT = 1 / 60;
const R = 0.3; // wheel radius (m)

function gearbox(gear = 1): Gearbox {
  const gb = new Gearbox({ ratios: GEAR_RATIOS, idle: 900, redline: 6200, topSpeed: 25, wheelRadius: R });
  gb.gear = gear;
  return gb;
}

/** Full throttle on a hill for `secs`, the driven wheel turning at `wheel` rad/s while the car moves at `ground` m/s. */
function drive(gb: Gearbox, wheel: number, ground: number, secs = 1, more: Partial<GearboxInput> = {}): void {
  for (let t = 0; t < secs; t += DT) {
    gb.update(DT, { wheelOmega: wheel, groundOmega: ground / R, throttle: 1, airborne: false, uphill: true, stopped: false, reverse: false, freeRev: false, ...more });
  }
}

describe('gearbox', () => {
  it('holds its gear while the driven wheel spins, as a front-drive car does starting up a steep hill', () => {
    const gb = gearbox();
    drive(gb, gb.maxWheelSpeed(), 0.5, 3); // the tyre at the rev limit, the car crawling
    expect(gb.spinning).toBe(true);
    expect(gb.gear).toBe(1);
    expect(gb.rpm).toBeGreaterThan(6000);
  });

  it('shifts up as soon as the tyre grips again', () => {
    const gb = gearbox();
    drive(gb, gb.maxWheelSpeed(), 0.5, 1);
    expect(gb.gear).toBe(1);
    drive(gb, gb.maxWheelSpeed(), gb.maxWheelSpeed() * R - 0.3, DT);
    expect(gb.spinning).toBe(false);
    expect(gb.gear).toBe(2);
  });

  it('takes a little slip, or a lot of it at speed, for grip', () => {
    const low = gearbox();
    drive(low, low.maxWheelSpeed(), low.maxWheelSpeed() * R - 1, DT); // 1 m/s of slip
    expect(low.gear).toBe(2);
    const fast = gearbox(4);
    drive(fast, fast.maxWheelSpeed(), fast.maxWheelSpeed() * R * 0.88, DT); // the tyre 2.4 m/s (12%) faster than the car, at 64 km/h
    expect(fast.spinning).toBe(false);
    expect(fast.gear).toBe(5);
  });

  it('never shifts up rolling backwards down a hill, and shifts down to pull harder', () => {
    const back = -gearbox(1).maxWheelSpeed(); // as fast backwards as 1st gear's rev limit
    const first = gearbox(1);
    drive(first, back, back * R, 2);
    expect(first.gear).toBe(1);
    const third = gearbox(3);
    drive(third, back, back * R, 2);
    expect(third.gear).toBe(1);
  });

  it('keeps its gear in the air', () => {
    const gb = gearbox(2);
    drive(gb, gb.maxWheelSpeed(), gb.maxWheelSpeed() * R, 1, { airborne: true });
    expect(gb.gear).toBe(2);
  });
});
