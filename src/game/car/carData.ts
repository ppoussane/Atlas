// Vehicles are data. A CLASS sets the physics (how it drives); a BODY sets the look and geometry. Every model
// belongs to a brand, and the garage lists brands first, then each brand's models. Cars and motorcycles share
// the same physics (a chassis on two sprung wheels); a bike's "cabin" is its rider.
// The models themselves live in models/: one file per car brand, and one for the motorcycles.

import { BENTLEY } from './models/bentley';
import { BMW } from './models/bmw';
import { BIKES } from './models/bikes';
import { IKCO } from './models/ikco';
import { MASERATI } from './models/maserati';
import { MERCEDES } from './models/mercedes';
import { PEUGEOT } from './models/peugeot';
import { PORSCHE } from './models/porsche';
import { ROLLS_ROYCE } from './models/rollsroyce';
import { SAIPA } from './models/saipa';
import { TOYOTA } from './models/toyota';
import type { FinishId } from './paints';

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

export type Pt = [number, number];

/**
 * A point on a drawn path, in meters: [x, y] is a corner, [x, y, s] a point the path runs smoothly through
 * (s = how round: 1 is a normal curve, less is tighter).
 */
export type Knot = [x: number, y: number, smooth?: number];
export type Path = Knot[];

/** Lamp lenses as seen from the side. */
export type LampKind = 'head' | 'drl' | 'tail' | 'amber' | 'fog' | 'dark' | 'reflector';

/** Wheel designs: five spokes, many thin spokes, five pairs, six, ten, five Y-spokes, a cross-spoke mesh. */
export type RimKind = 'five' | 'multi' | 'twin' | 'six' | 'ten' | 'y' | 'mesh';

/**
 * Everything needed to draw a car body from the side. Coordinates in meters, y down, car facing right; the shapes
 * were traced over photos of the real cars, lined up on the wheels.
 */
export interface BodyStyle {
  /** The silhouette (closed). */
  outline: Path;
  /** The glasshouse's black parts (window frames, black pillars), drawn under the glass. */
  dlo: Path[];
  /** Window glass. */
  glass: Path[];
  /** A strip round the glasshouse, e.g. chrome. */
  dloTrim?: string;
  /** A roof panel in another colour, e.g. carbon fibre. */
  roof?: { path: Path; color: string };
  /** Shading on the body side: darker (e.g. a concave lower door) and lighter areas. */
  shade?: Path[];
  shine?: Path[];
  /** Character lines (open): a sharp edge catching the light, with a shadow under it. */
  creases: Path[];
  /** Panel gaps (open): doors, bonnet, boot lid, bumpers. */
  seams: Path[];
  /** Door handles: left end (x, y of its middle) and length. */
  handles: [x: number, y: number, w: number][];
  /** Handle colour (default: the paint). */
  handleColor?: string;
  /** Black plastic: sills, bumper corners, cladding (closed). */
  trims?: Path[];
  /** Grilles, intakes and vents seen from the side (dark, closed). */
  openings?: Path[];
  /** Thin bright strips (open), e.g. chrome. */
  chrome?: Path[];
  lamps: { path: Path; kind: LampKind }[];
  /** The door mirror: its head (in `color`, default the paint) and the stalk it stands on. */
  mirror: { head: Path; stalk?: Path; color?: string };
  fuelDoor?: Path;
  /**
   * Wheel arches: the opening's shape around each wheel centre (default a circle of archRadius), and black
   * cladding of this width round it.
   */
  arch?: { path?: Path; cladding?: number };
  roofRails?: { path: Path; color?: string };
  spoiler?: Path;
  /** A spare wheel on the tailgate, under a hard cover. */
  spare?: { x: number; y: number; r: number; cover: string };
  sideStep?: [x0: number, x1: number, y: number];
  /** A round headlamp (x, y, radius), e.g. on a classic off-roader. */
  roundLight?: [x: number, y: number, r: number];
  /** Indicator lamp on top of the front wing. */
  wingLamp?: Pt;
  /** Exposed door hinges (x, y of each). */
  hinges?: Pt[];
  rim?: RimKind;
  /** Rim colour (default silver). */
  rimColor?: string;
  /** Rim size as a share of the wheel radius (default 0.62): big rims have thin tyres. */
  rimSize?: number;
}

/** A motorcycle's look: colours and decals on a trail or race frame (geometry comes from the frame type). */
export interface BikeStyle {
  type: 'trail' | 'race' | 'street';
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
  /** How the paint looks (default gloss); set with a paint job from the garage (paints.ts). */
  finish?: FinishId;
  /** Names the paint job in texture keys, so a repainted vehicle gets its own textures. */
  paintKey?: string;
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
  /** Accent colour for the brand in the garage. */
  color: string;
  /** Where the brand comes from, shown in the garage. */
  country: string;
}

/** Garage order: car brands, then motorcycle brands. Names only, no logos. */
export const BRANDS: Brand[] = [
  { id: 'toyota', name: 'Toyota', kind: 'car', color: '#d8202f', country: 'Japan' },
  { id: 'saipa', name: 'Saipa', kind: 'car', color: '#1f5fae', country: 'Iran' },
  { id: 'ikco', name: 'Iran Khodro', kind: 'car', color: '#0a4f9c', country: 'Iran' },
  { id: 'peugeot', name: 'Peugeot', kind: 'car', color: '#33415c', country: 'France' },
  { id: 'mercedes', name: 'Mercedes-Benz', kind: 'car', color: '#5b6673', country: 'Germany' },
  { id: 'bmw', name: 'BMW', kind: 'car', color: '#1c69d4', country: 'Germany' },
  { id: 'porsche', name: 'Porsche', kind: 'car', color: '#a3281f', country: 'Germany' },
  { id: 'maserati', name: 'Maserati', kind: 'car', color: '#16325c', country: 'Italy' },
  { id: 'bentley', name: 'Bentley', kind: 'car', color: '#2f6b4f', country: 'United Kingdom' },
  { id: 'rollsroyce', name: 'Rolls-Royce', kind: 'car', color: '#5b4f86', country: 'United Kingdom' },
  { id: 'kawasaki', name: 'Kawasaki', kind: 'bike', color: '#4fa31a', country: 'Japan' },
  { id: 'honda', name: 'Honda', kind: 'bike', color: '#cc1f2d', country: 'Japan' },
  { id: 'ducati', name: 'Ducati', kind: 'bike', color: '#c4161c', country: 'Italy' },
  { id: 'yamaha', name: 'Yamaha', kind: 'bike', color: '#1d4fa3', country: 'Japan' },
];

/** Every vehicle, in garage order: brand by brand, cheapest first. */
export const CARS: CarModel[] = [
  ...TOYOTA,
  ...SAIPA,
  ...IKCO,
  ...PEUGEOT,
  ...MERCEDES,
  ...BMW,
  ...PORSCHE,
  ...MASERATI,
  ...BENTLEY,
  ...ROLLS_ROYCE,
  ...BIKES,
];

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
