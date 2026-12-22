/**
 * Taking off (a "تیک‌آف"): the trick of the start lights. With the second light on, both pedals together set the driven
 * wheel spinning on the spot, squealing and smoking. Still spinning when the third light comes on, it has earned a
 * take-off: on green the vehicle shoots off with its wheels spinning (car/Vehicle.ts has the physics). These are only the
 * rules: which light, which pedals and when.
 */

/** Letting go of a pedal this little before the third light still counts (s): nobody hits it exactly. */
export const TAKEOFF_EARLY = 0.15;
/** After green, a take-off waits this long for the gas (s), for thumbs that came off both pedals. */
export const TAKEOFF_LATE = 0.5;

export class TakeOff {
  /** The driven wheel spins on the spot. */
  spinning = false;
  /** It was spinning when the third light came on. */
  earned = false;
  private letGo = 0;
  private late = 0;

  /** A moment at the lights, with this many of them on. */
  wait(lights: number, gas: boolean, brake: boolean, dt: number): void {
    if (lights === 2) {
      this.letGo = gas && brake ? 0 : this.letGo + dt;
      this.spinning = (gas && brake) || (this.spinning && this.letGo < TAKEOFF_EARLY);
    } else if (lights === 3) {
      if (this.spinning) this.earned = true;
      // From here on the gas alone keeps it spinning.
      this.spinning = this.earned && gas;
    }
  }

  /** A moment after green. True once, when it takes off. */
  go(gas: boolean, dt: number): boolean {
    this.spinning = false;
    if (!this.earned) return false;
    this.late += dt;
    if (!gas && this.late < TAKEOFF_LATE) return false;
    this.earned = false;
    return gas;
  }
}
