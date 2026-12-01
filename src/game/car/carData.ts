// Vehicles are data. A CLASS sets the physics (how it drives); a BODY sets the look and geometry. Every model
// belongs to a brand, and the garage lists brands first, then each brand's models. Cars and motorcycles share
// the same physics (a chassis on two sprung wheels); a bike's "cabin" is its rider.
// The models themselves live in models/: one file per car brand, and one for the motorcycles.

import { BMW } from './models/bmw';
import { BIKES } from './models/bikes';
import { MERCEDES } from './models/mercedes';
import { TOYOTA } from './models/toyota';

export interface CarClass {
  id: string;
  name: string;
  price: number; // coins to unlock (0 = starter car)
  upgradeBase: number; // cost of the first upgrade level
  enginePitch: number; // engine sound voice (lower = bigger engine)
  idleRpm: number;
  redline: number; // rpm where the gearbox runs out of revs
  mass: number; // chassis mass
  comY: number; // centre of mass, meters below chassis origin (y-down)
  gyration: number; // radius of gyration (m): lower = flips more easily
  wheelDensity: number;
  torque: number; // total wheel torque
  rearShare: number; // 0..1 share of torque on the rear wheel (1 = RWD, 0 = FWD)
  topSpeed: number; // m/s
  reverseSpeed: number; // m/s
  brakeTorque: number;
  rollResist: number; // coasting drag torque per wheel
  airTorque: number; // rotation control while airborne
  suspensionHz: number;
  suspensionDamping: number;
  grip: number; // tyre friction
  fuelCapacity: number;
  fuelUse: number; // per second at full throttle
  fuelIdle: number; // per second just running
  health: number;
  bodyHitScale: number; // multiplier on damage from body (not roof) hits
  /** Forward gear ratios, 1st first (default: the cars' five speeds). */
  gears?: number[];
  /** Seconds with the clutch open on each shift (default 0.22; a race bike's quickshifter is much quicker). */
  shiftTime?: number;
  /** Grip on mud compared with clean road (default 0.55; knobbly tyres do better, road tyres worse). */
  mudGrip?: number;
}

/** Path segments in meters: move, line, quadratic curve. */
export type Seg = ['M', number, number] | ['L', number, number] | ['Q', number, number, number, number];
export type Pt = [number, number];
type Line = [y: number, x0: number, x1: number];

/** Everything needed to draw a car body. Coordinates in meters, y down, car facing right. */
export interface BodyStyle {
  outline: Seg[];
  windows: Pt[][];
  pillars: [x: number, y: number, w: number, h: number][];
  belt: Line; // chrome strip under the windows
  shoulder: Line; // highlight along the shoulder
  crease: Line; // faint lower highlight
  seams: Seg[][];
  handles: Pt[];
  cladding?: number; // y where the dark lower trim starts
  headlight: Pt[];
  taillight: Pt[];
  mirror: Pt;
  grille: [x: number, y: number, w: number, h: number];
  fogLight: Pt;
  fuelCap: Pt;
  roofRails?: [x0: number, x1: number, y: number];
  roofRack?: [x0: number, x1: number, y: number];
  spoiler?: Pt[];
  spare?: [x: number, y: number, r: number];
  bullBar?: [x: number, yTop: number, yBottom: number];
  sideStep?: [x0: number, x1: number, y: number];
  /** Round headlight instead of the `headlight` shape (x, y, radius), e.g. on a classic off-roader. */
  roundLight?: [x: number, y: number, r: number];
  /** Indicator lamp on top of the front wing. */
  wingLamp?: Pt;
  /** Exposed door hinges (x, y of each). */
  hinges?: Pt[];
  /** A chrome strip along the side (y, x0, x1). */
  trim?: Line;
  /** Wheel design: 'five' (default) or 'multi' (many thin spokes) or 'twin' (paired spokes). */
  rim?: 'five' | 'multi' | 'twin';
  /** Rim colour (default silver). */
  rimColor?: string;
}

/** A motorcycle's look: colours and decals on a trail or race frame (geometry comes from the frame type). */
export interface BikeStyle {
  type: 'trail' | 'race';
  /** Plastics or fairing: main colour, second colour, stripe colour. */
  main: string;
  second: string;
  stripe: string;
  frame: string;
  seat: string;
  /** Rim colour. */
  rim: string;
  /** Inner fork tubes (gold on the race bikes). */
  fork: string;
  number: string;
  /** Short model text on the side (no logos). */
  decal: string;
}

/** The rider: riding gear colours. Race bikes have a woman rider (ponytail out of the helmet). */
export interface RiderStyle {
  woman: boolean;
  suit: string;
  suit2: string;
  stripe: string;
  helmet: string;
  helmet2: string;
  visor: string;
  hair: string;
  boots: string;
  gloves: string;
}

interface BodyBase {
  id: string;
  classId: string;
  /** The model's name without the brand, e.g. "Land Cruiser 300". */
  name: string;
  art: { left: number; top: number; right: number; bottom: number };
  wheelRadius: number;
  wheelRear: { x: number; y: number };
  wheelFront: { x: number; y: number };
  /** Convex collision parts. "cabin" hits (roof, or a bike's rider) hurt more than "body" hits. */
  hull: { kind: 'body' | 'cabin'; points: Pt[] }[];
  tailpipe: { x: number; y: number };
  paint: { light: string; base: string; dark: string };
}

export interface CarBodyDef extends BodyBase {
  kind: 'car';
  archRadius: number;
  style: BodyStyle;
}

export interface BikeBodyDef extends BodyBase {
  kind: 'bike';
  /** Top of the fork (steering head) and the swingarm pivot, in chassis coordinates. */
  head: Pt;
  pivot: Pt;
  bike: BikeStyle;
  rider: RiderStyle;
}

export type VehicleBody = CarBodyDef | BikeBodyDef;
export type VehicleKind = VehicleBody['kind'];

export interface CarModel {
  brand: string;
  /** What kind of vehicle it is, shown in the garage ("Crossover", "Trail bike"...). */
  segment: string;
  cls: CarClass;
  body: VehicleBody;
}

export interface Brand {
  id: string;
  name: string;
  kind: VehicleKind;
  /** Accent colour for the brand's tab in the garage. */
  color: string;
}

/** Garage order: car brands, then motorcycle brands. Names only, no logos. */
export const BRANDS: Brand[] = [
  { id: 'toyota', name: 'Toyota', kind: 'car', color: '#d8202f' },
  { id: 'mercedes', name: 'Mercedes-Benz', kind: 'car', color: '#5b6673' },
  { id: 'bmw', name: 'BMW', kind: 'car', color: '#1c69d4' },
  { id: 'kawasaki', name: 'Kawasaki', kind: 'bike', color: '#4fa31a' },
  { id: 'honda', name: 'Honda', kind: 'bike', color: '#cc1f2d' },
  { id: 'ducati', name: 'Ducati', kind: 'bike', color: '#c4161c' },
  { id: 'yamaha', name: 'Yamaha', kind: 'bike', color: '#1d4fa3' },
];

/** Every vehicle, in garage order: brand by brand, cheapest first. */
export const CARS: CarModel[] = [...TOYOTA, ...MERCEDES, ...BMW, ...BIKES];

/** The car everyone starts with. */
export const STARTER_CAR = 'toyota-corolla-cross';

/**
 * The first cars had made-up names. Saves and leaderboards may still hold their ids, which now mean these
 * Toyotas (same physics, so nothing bought or driven changes).
 */
export const LEGACY_CAR_IDS: Record<string, string> = {
  sedan: 'toyota-corolla',
  crossover: 'toyota-corolla-cross',
  suv: 'toyota-prado',
  bigsuv: 'toyota-lc300',
};

/** A car id as the game knows it today (old ids are translated; unknown ids stay as they are). */
export function carId(id: string): string {
  return LEGACY_CAR_IDS[id] ?? id;
}

/** The model for an id (old ids too), or null if there is no such vehicle. */
export function findCar(id: string): CarModel | null {
  const canonical = carId(id);
  return CARS.find((c) => c.cls.id === canonical) ?? null;
}

export function getCar(id: string): CarModel {
  return findCar(id) ?? (findCar(STARTER_CAR) as CarModel);
}

export function getBrand(id: string): Brand {
  return BRANDS.find((b) => b.id === id) ?? BRANDS[0];
}

/** "Toyota Land Cruiser 300". */
export function fullName(car: CarModel): string {
  return `${getBrand(car.brand).name} ${car.body.name}`;
}

export function brandModels(brandId: string): CarModel[] {
  return CARS.filter((c) => c.brand === brandId);
}
