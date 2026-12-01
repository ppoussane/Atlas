// Live dashboard numbers. The game writes these every frame and the dashboard
// reads them in its own animation loop, so the gauges move smoothly without
// re-rendering React 60 times a second.

export const telemetry = {
  rpm: 0,
  redline: 6000,
  /** Dial ranges: rpm x 1000 and km/h (motorcycles rev higher, the fastest vehicles need a longer scale). */
  tachMax: 8,
  speedMax: 120,
  speedKmh: 0,
  /** Which instruments: the car's dials and shifter, or a motorcycle's screen (trail LCD or race TFT). */
  cluster: 'car' as 'car' | 'trail' | 'race',
  /** Forward gears in the gearbox. */
  gears: 5,
  gear: 'N',
  shifting: false,
};
