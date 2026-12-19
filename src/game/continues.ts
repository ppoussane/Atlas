// Carrying on a run that ended (out of fuel, wrecked or flipped over) by paying coins: what it costs, and where the
// car goes back on the road. RaceScene makes the offer and App shows it (ContinueOffer in ui/Screens.tsx).

/** Coins for each kilometre started: carrying on at 400 m costs 100, at 1.2 km 200, at 2.5 km 300 (the first time). */
export const CONTINUE_PER_KM = 100;

/**
 * What it costs to carry on a run that ended `distance` meters along the road, when it has been carried on `continues`
 * times already: the further it got, the more, and double for each time before (at 1.2 km 200, then 400, then 800).
 */
export function continuePrice(distance: number, continues: number): number {
  return CONTINUE_PER_KM * (Math.floor(Math.max(0, distance) / 1000) + 1) * 2 ** Math.max(0, continues);
}

/** How far back (m) a car may be put to find road it can drive off from. */
export const SPOT_BACK = 25;
/** Gentle road: no steeper than this (rise over run) under the car... */
const SPOT_SLOPE = 0.3;
/** ...and bending this little along it (no dip's bottom, crest or speed bump under its belly). */
const SPOT_BEND = 0.2;
/** A place further back must be this much gentler (in slope) to be worth going back for. */
const SPOT_BETTER = 0.02;

/**
 * Where to put a car back on the road, its body's x: the nearest place at or behind `x` (never before `min`) where the
 * road under it is gentle, so it can drive off; with none within SPOT_BACK, the gentlest there is. `height` is the
 * road's height at x (meters, up); `rear` and `front` are the wheels' x on the body.
 */
export function restartSpot(height: (x: number) => number, x: number, min: number, rear: number, front: number): number {
  const slope = (at: number) => (height(at + 0.25) - height(at - 0.25)) / 0.5;
  // The road under the car, every 25 cm from wheel to wheel: how steep it gets, and how much it bends.
  const under = (at: number) => {
    const n = Math.max(2, Math.ceil((front - rear) / 0.25));
    let lo = Infinity;
    let hi = -Infinity;
    for (let i = 0; i <= n; i++) {
      const s = slope(at + rear + ((front - rear) * i) / n);
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
    return { steep: Math.max(Math.abs(lo), Math.abs(hi)), bend: hi - lo };
  };
  let best = Math.max(min, x);
  let bestScore = Infinity;
  for (let back = 0; back <= SPOT_BACK; back += 0.5) {
    const at = x - back;
    if (at < min) break;
    const { steep, bend } = under(at);
    if (steep <= SPOT_SLOPE && bend <= SPOT_BEND) return at;
    if (steep + bend < bestScore - SPOT_BETTER) {
      bestScore = steep + bend;
      best = at;
    }
  }
  return best;
}
