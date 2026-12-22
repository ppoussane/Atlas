// An automatic gearbox. It works out engine rpm from wheel speed and the
// current gear, shifts up and down based on rpm, throttle, hills and whether
// the car is in the air, holds its gear while the driven wheel spins, and
// briefly cuts power while the clutch is open.

export interface GearboxSpec {
  ratios: number[]; // forward gear ratios, 1st gear first
  idle: number; // rpm
  redline: number; // rpm
  topSpeed: number; // m/s at the redline in top gear
  wheelRadius: number; // m
  /** Seconds with the clutch open on each shift (default SHIFT_TIME). */
  shiftTime?: number;
}

export interface GearboxInput {
  wheelOmega: number; // driven wheel angular speed (rad/s)
  /** How fast the driven wheel moves along the road, as the angular speed (rad/s) it would turn at without slipping. */
  groundOmega: number;
  throttle: number; // 0..1
  airborne: boolean;
  uphill: boolean;
  stopped: boolean;
  reverse: boolean;
  freeRev: boolean; // waiting at the start lights: engine revs, wheels don't turn
  hold?: boolean; // taking off: in 1st until that's over, then catchUp() finds the gear
}

export const GEAR_RATIOS = [3.3, 2.15, 1.55, 1.18, 0.95];
/** Motorcycles: six closer gears, with the same 1st, 2nd and top gear as the cars (same launch and top speed). */
export const BIKE_GEAR_RATIOS = [3.3, 2.15, 1.65, 1.33, 1.1, 0.95];
const SHIFT_TIME = 0.22; // seconds with the clutch open
const SHIFT_COOLDOWN = 0.5; // seconds before the next shift
/**
 * Wheelspin: the driven tyre's tread runs at least this much faster than the wheel moves along the road (m/s), and by
 * at least this share of its speed.
 */
const SPIN_SLIP = 1.5;
const SPIN_SHARE = 1.25;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export class Gearbox {
  gear = 1;
  reverse = false;
  rpm: number;
  shiftTimer = 0;
  /** The driven wheel turns much faster than the car moves (wheelspin): the gearbox holds its gear. */
  spinning = false;
  private cooldown = 0;
  onShift: ((dir: 1 | -1, gear: number) => void) | null = null;

  constructor(private readonly spec: GearboxSpec) {
    this.rpm = spec.idle;
  }

  get count(): number {
    return this.spec.ratios.length;
  }

  get redline(): number {
    return this.spec.redline;
  }

  get shifting(): boolean {
    return this.shiftTimer > 0;
  }

  /** Wheel angular speed (rad/s) that puts the engine at the redline in a gear. */
  maxWheelSpeed(gear = this.gear): number {
    const { ratios, topSpeed, wheelRadius } = this.spec;
    return (topSpeed / wheelRadius) * (ratios[ratios.length - 1] / ratios[gear - 1]);
  }

  /** Engine rpm for a wheel speed in a gear. */
  rpmFor(wheelOmega: number, gear = this.gear): number {
    return this.spec.redline * (Math.abs(wheelOmega) / this.maxWheelSpeed(gear));
  }

  /** Wheel torque multiplier: gear ratio (relative to 2nd), engine torque curve, and the clutch. */
  torqueFactor(): number {
    const { ratios } = this.spec;
    const clutch = this.shiftTimer > 0 ? 0.25 : 1;
    return (ratios[this.gear - 1] / ratios[1]) * this.curve(this.rpm) * clutch;
  }

  private curve(rpm: number): number {
    const { idle, redline } = this.spec;
    const peak = redline * 0.62;
    if (rpm <= peak) return 0.78 + 0.22 * Math.max(0, (rpm - idle) / (peak - idle));
    return 1 - 0.2 * Math.min(1, (rpm - peak) / (redline - peak));
  }

  update(dt: number, s: GearboxInput): void {
    const { idle, redline, wheelRadius } = this.spec;
    this.shiftTimer = Math.max(0, this.shiftTimer - dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.reverse = s.reverse;
    this.spinning = (s.wheelOmega - s.groundOmega) * wheelRadius > SPIN_SLIP && s.wheelOmega > s.groundOmega * SPIN_SHARE;

    let target: number;
    if (s.freeRev) {
      this.gear = 1;
      target = idle + s.throttle * (redline - idle) * 0.8;
    } else if (s.reverse) {
      this.gear = 1;
      target = Math.min(redline * 0.9, Math.max(idle + 500, this.rpmFor(s.wheelOmega, 1) * 0.8));
    } else {
      if (s.stopped && s.throttle < 0.05) this.gear = 1;
      // Shift points move with the throttle: gentle driving shifts early, flat out shifts late.
      // Climbing holds lower gears longer. No shifting in the air.
      // Engines that rev past 7000 (motorcycles) shift at the same share of their range as the cars.
      // No shifting up while the wheel spins (a front-drive car starting up a steep hill, where the weight leaves its
      // front wheels) or while the car rolls backwards: the car isn't going as fast as its wheel, and a higher gear
      // would pull less, with the power cut while the clutch is open on top, so on a hill it would roll back.
      if (!s.airborne && !s.hold && this.cooldown === 0 && this.shiftTimer === 0) {
        const k = Math.max(1, redline / 7000);
        const wheelRpm = this.rpmFor(Math.max(0, s.wheelOmega));
        const up = Math.min(redline - 150, lerp(3300 * k, redline - 250, s.throttle) + (s.uphill ? 450 * k : 0));
        const down = (lerp(1300, 2600, s.throttle) + (s.uphill ? 600 : 0)) * k;
        if (wheelRpm > up && this.gear < this.count && !this.spinning) this.shift(1);
        else if (wheelRpm < down && this.gear > 1) this.shift(-1);
      }
      target = Math.max(idle + s.throttle * 400, this.rpmFor(s.wheelOmega));
      if (this.shiftTimer > 0) target *= 0.92; // small dip while the clutch is open
    }
    const rate = s.freeRev ? 6 : 14;
    this.rpm += (Math.min(redline, target) - this.rpm) * (1 - Math.exp(-dt * rate));
  }

  /**
   * After a take-off, straight into the gear for the speed the vehicle has by now: held in 1st with its wheels far
   * ahead of it, it would have to go through the gears one by one, braked by the engine in each.
   */
  catchUp(groundOmega: number): void {
    let gear = this.gear;
    while (gear < this.count && this.rpmFor(groundOmega, gear) > this.redline * 0.8) gear++;
    if (gear === this.gear) return;
    this.gear = gear - 1;
    this.shift(1);
  }

  /** What the gear display shows: R, N or the gear number. */
  label(stopped: boolean, throttle: number): string {
    if (this.reverse) return 'R';
    if (stopped && throttle < 0.05) return 'N';
    return String(this.gear);
  }

  private shift(dir: 1 | -1): void {
    this.gear += dir;
    this.shiftTimer = this.spec.shiftTime ?? SHIFT_TIME;
    this.cooldown = SHIFT_COOLDOWN;
    this.onShift?.(dir, this.gear);
  }
}
