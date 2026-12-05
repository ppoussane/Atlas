import type { BikeBodyDef, BikeStyle, CarClass, CarModel, RiderStyle } from '../carData';
import { BIKE_GEAR_RATIOS, GEAR_RATIOS } from '../gearbox';

// Motorcycles: trail bikes (Kawasaki, Honda), race bikes in the style of the MotoGP grid (Kawasaki, Honda,
// Ducati, Yamaha) and a street bike, the Honda CG125 that every Iranian city runs on. Each kind shares one frame
// geometry; the models differ in physics and colours. Trail riders wear motocross gear; the race bikes have a
// woman rider in one-piece leathers; the CG125's rider is in his everyday jacket and jeans.

type Geometry = Omit<BikeBodyDef, 'id' | 'classId' | 'name' | 'paint' | 'bike' | 'rider' | 'kind'>;

/** A trail bike, rider sitting up. Ground at y = 0.63. */
const TRAIL: Geometry = {
  art: { left: -1.12, top: -1.3, right: 1.14, bottom: 0.66 },
  wheelRadius: 0.35,
  wheelRear: { x: -0.72, y: 0.28 },
  wheelFront: { x: 0.74, y: 0.28 },
  head: [0.44, -0.42],
  pivot: [-0.1, 0.1],
  hull: [
    { kind: 'body', points: [[-0.62, -0.32], [0.46, -0.46], [0.56, -0.24], [0.32, 0.3], [-0.12, 0.32], [-0.5, 0.05]] },
    { kind: 'cabin', points: [[-0.36, -0.4], [-0.04, -1.02], [0.12, -1.24], [0.28, -1.14], [0.24, -0.84], [0.02, -0.44]] },
  ],
  tailpipe: { x: -0.9, y: -0.2 },
};

/** A race bike, rider tucked in behind the screen. Ground at y = 0.58. */
const RACE: Geometry = {
  art: { left: -1.08, top: -0.88, right: 1.08, bottom: 0.61 },
  wheelRadius: 0.31,
  wheelRear: { x: -0.71, y: 0.27 },
  wheelFront: { x: 0.72, y: 0.27 },
  head: [0.47, -0.34],
  pivot: [-0.14, 0.04],
  hull: [
    { kind: 'body', points: [[-0.92, -0.42], [0.5, -0.62], [0.88, -0.28], [0.56, 0.38], [-0.2, 0.42], [-0.62, 0.08]] },
    { kind: 'cabin', points: [[-0.52, -0.42], [-0.3, -0.7], [0.12, -0.8], [0.42, -0.76], [0.38, -0.52], [-0.1, -0.44]] },
  ],
  tailpipe: { x: -0.5, y: 0.14 },
};

/**
 * A street bike, the CG125: a small upright commuter (18-inch wheels, 1.25 m wheelbase, seat 0.77 m up, 1.95 m
 * long), rider sitting upright. Ground at y = 0.585.
 */
const STREET: Geometry = {
  art: { left: -0.98, top: -1.02, right: 0.95, bottom: 0.6 },
  wheelRadius: 0.295,
  wheelRear: { x: -0.62, y: 0.29 },
  wheelFront: { x: 0.63, y: 0.29 },
  head: [0.32, -0.36],
  pivot: [-0.1, 0.12],
  hull: [
    { kind: 'body', points: [[-0.9, -0.26], [0.3, -0.38], [0.54, -0.3], [0.52, -0.12], [0.3, 0.38], [-0.12, 0.4], [-0.56, 0.04]] },
    { kind: 'cabin', points: [[-0.42, -0.21], [-0.45, -0.6], [-0.3, -0.98], [-0.1, -1.0], [0.02, -0.86], [-0.08, -0.5], [-0.16, -0.21]] },
  ],
  tailpipe: { x: -0.92, y: 0.28 },
};

interface Spec {
  brand: string;
  id: string;
  name: string;
  segment: string;
  geometry: Geometry;
  cls: Omit<CarClass, 'id' | 'name'>;
  paint: BikeBodyDef['paint'];
  bike: BikeStyle;
  rider: RiderStyle;
}

function bike(s: Spec): CarModel {
  return {
    brand: s.brand,
    segment: s.segment,
    cls: { id: s.id, name: s.segment, ...s.cls },
    body: { kind: 'bike', id: s.id, classId: s.id, name: s.name, paint: s.paint, bike: s.bike, rider: s.rider, ...s.geometry },
  };
}

/** Physics shared by the trail bikes: light, soft long-travel suspension, knobbly tyres, easy to flip. */
const TRAIL_CLASS: Omit<CarClass, 'id' | 'name'> = {
  price: 2500,
  upgradeBase: 260,
  enginePitch: 1.45,
  idleRpm: 1300,
  redline: 10000,
  mass: 5.2,
  comY: -0.12,
  gyration: 0.5,
  wheelDensity: 1.1,
  torque: 30,
  rearShare: 1,
  topSpeed: 18.5,
  reverseSpeed: 4,
  brakeTorque: 34,
  rollResist: 0.45,
  airTorque: 8.5,
  suspensionHz: 3.6,
  suspensionDamping: 0.55,
  grip: 1.25,
  fuelCapacity: 70,
  fuelUse: 1.9,
  fuelIdle: 0.25,
  health: 60,
  bodyHitScale: 0.8,
  gears: BIKE_GEAR_RATIOS,
  shiftTime: 0.14,
  mudGrip: 0.85,
};

/** Physics shared by the race bikes: very fast, stiff, road tyres (less grip on dirt), and fragile. */
const RACE_CLASS: Omit<CarClass, 'id' | 'name'> = {
  price: 11000,
  upgradeBase: 600,
  enginePitch: 1.7,
  idleRpm: 1500,
  redline: 14000,
  mass: 5.6,
  comY: -0.06,
  gyration: 0.52,
  wheelDensity: 1.2,
  torque: 44,
  rearShare: 1,
  topSpeed: 28,
  reverseSpeed: 4,
  brakeTorque: 48,
  rollResist: 0.4,
  airTorque: 10,
  suspensionHz: 5.4,
  suspensionDamping: 0.62,
  grip: 1.08,
  fuelCapacity: 75,
  fuelUse: 2.6,
  fuelIdle: 0.3,
  health: 55,
  bodyHitScale: 1.1,
  gears: BIKE_GEAR_RATIOS,
  shiftTime: 0.07, // quickshifter
  mudGrip: 0.45, // road tyres
};

/**
 * Physics of the street bike: the cheapest motorcycle. A small air-cooled single: weak, slow and thrifty, with
 * ordinary suspension, road tyres and a rider sitting up high on a short bike.
 */
const STREET_CLASS: Omit<CarClass, 'id' | 'name'> = {
  price: 1800,
  upgradeBase: 220,
  enginePitch: 1.5,
  idleRpm: 1400,
  redline: 9000,
  mass: 4.8,
  comY: -0.09,
  gyration: 0.46,
  wheelDensity: 1.3,
  torque: 21,
  rearShare: 1,
  topSpeed: 16,
  reverseSpeed: 3.5,
  brakeTorque: 28,
  rollResist: 0.42,
  airTorque: 7.5,
  suspensionHz: 4.6,
  suspensionDamping: 0.58,
  grip: 1.12,
  fuelCapacity: 65,
  fuelUse: 1.7,
  fuelIdle: 0.2,
  health: 60,
  bodyHitScale: 0.9,
  gears: GEAR_RATIOS, // a five-speed box, like the later CG125s (the cars' ratios)
  shiftTime: 0.18,
  mudGrip: 0.6, // road tyres
};

const trailRider = (suit: string, suit2: string, stripe: string, helmet: string, helmet2: string): RiderStyle => ({
  woman: false,
  suit,
  suit2,
  stripe,
  helmet,
  helmet2,
  visor: '#2a2f38',
  hair: '#3a2a20',
  boots: '#f2f4f7',
  gloves: '#22262d',
});

const raceRider = (suit: string, suit2: string, stripe: string, helmet: string, helmet2: string, hair: string): RiderStyle => ({
  woman: true,
  suit,
  suit2,
  stripe,
  helmet,
  helmet2,
  visor: '#1d2a3c',
  hair,
  boots: '#1f2329',
  gloves: '#1f2329',
});

export const BIKES: CarModel[] = [
  bike({
    brand: 'kawasaki',
    id: 'kawasaki-klx300',
    name: 'KLX300',
    segment: 'Trail bike',
    geometry: TRAIL,
    cls: { ...TRAIL_CLASS },
    paint: { light: '#a5e85a', base: '#5cb82a', dark: '#3a7d16' },
    bike: { type: 'trail', main: '#5cb82a', second: '#f4f6f8', stripe: '#1d2127', frame: '#2a2e35', seat: '#1d2026', rim: '#2a2e35', fork: '#c9ced6', number: '12', decal: 'KLX' },
    rider: trailRider('#5cb82a', '#1d2127', '#f4f6f8', '#5cb82a', '#1d2127'),
  }),
  bike({
    brand: 'kawasaki',
    id: 'kawasaki-ninja-zx10rr',
    name: 'Ninja ZX-10RR',
    segment: 'Race bike',
    geometry: RACE,
    cls: { ...RACE_CLASS, price: 11000, health: 60, bodyHitScale: 1.0 },
    paint: { light: '#9fe25a', base: '#5cb82a', dark: '#357812' },
    bike: { type: 'race', main: '#5cb82a', second: '#1d2127', stripe: '#f4f6f8', frame: '#2b3038', seat: '#1d2026', rim: '#2b3038', fork: '#d8a531', number: '65', decal: 'ZX-10RR' },
    rider: raceRider('#1d2127', '#5cb82a', '#f4f6f8', '#5cb82a', '#1d2127', '#2a1c14'),
  }),
  bike({
    brand: 'honda',
    id: 'honda-cg125',
    name: 'CG125',
    segment: 'Street bike',
    geometry: STREET,
    cls: { ...STREET_CLASS },
    paint: { light: '#f0505a', base: '#c8102e', dark: '#7c0a1c' },
    bike: { type: 'street', main: '#c8102e', second: '#d9a93a', stripe: '#f4f6f8', frame: '#1f2228', seat: '#1a1c21', rim: '#d7dce3', fork: '#d7dce3', number: '125', decal: 'CG125' },
    rider: {
      woman: false,
      suit: '#4a3427', // brown leather jacket
      suit2: '#3a5a8c', // jeans
      stripe: '#c9a476',
      helmet: '#f2f3f5',
      helmet2: '#c8102e',
      visor: '#3a4656',
      hair: '#2a1d16',
      boots: '#3b2a1f',
      gloves: '#24272d',
    },
  }),
  bike({
    brand: 'honda',
    id: 'honda-crf300l',
    name: 'CRF300L',
    segment: 'Trail bike',
    geometry: TRAIL,
    cls: { ...TRAIL_CLASS, price: 2800, torque: 31, topSpeed: 19, grip: 1.22, suspensionHz: 3.8, health: 62, fuelCapacity: 74 },
    paint: { light: '#ff6b6b', base: '#d8202f', dark: '#8f1420' },
    bike: { type: 'trail', main: '#d8202f', second: '#f4f6f8', stripe: '#1f3fa0', frame: '#c9ced6', seat: '#1d2026', rim: '#2a2e35', fork: '#c9ced6', number: '7', decal: 'CRF' },
    rider: trailRider('#d8202f', '#f4f6f8', '#1f3fa0', '#f4f6f8', '#d8202f'),
  }),
  bike({
    brand: 'honda',
    id: 'honda-cbr1000rr-r',
    name: 'CBR1000RR-R Fireblade',
    segment: 'Race bike',
    geometry: RACE,
    cls: { ...RACE_CLASS, price: 11500, torque: 45, topSpeed: 28.5 },
    paint: { light: '#ff6b6b', base: '#d8202f', dark: '#8f1420' },
    bike: { type: 'race', main: '#f4f6f8', second: '#d8202f', stripe: '#1f3fa0', frame: '#2b3038', seat: '#1d2026', rim: '#d8202f', fork: '#d8a531', number: '93', decal: 'FIREBLADE' },
    rider: raceRider('#f4f6f8', '#d8202f', '#1f3fa0', '#f4f6f8', '#d8202f', '#5a3a22'),
  }),
  bike({
    brand: 'ducati',
    id: 'ducati-panigale-v4',
    name: 'Panigale V4 R',
    segment: 'Race bike',
    geometry: RACE,
    cls: { ...RACE_CLASS, price: 13000, torque: 48, topSpeed: 29.5, grip: 1.06, health: 52 },
    paint: { light: '#ff5a52', base: '#d0161c', dark: '#850c10' },
    bike: { type: 'race', main: '#d0161c', second: '#1d2127', stripe: '#f4f6f8', frame: '#c0161c', seat: '#1d2026', rim: '#1d2127', fork: '#d8a531', number: '63', decal: 'V4 R' },
    rider: raceRider('#d0161c', '#1d2127', '#f4f6f8', '#d0161c', '#f4f6f8', '#121212'),
  }),
  bike({
    brand: 'yamaha',
    id: 'yamaha-yzf-r1',
    name: 'YZF-R1M',
    segment: 'Race bike',
    geometry: RACE,
    cls: { ...RACE_CLASS, price: 12000, torque: 45, topSpeed: 28.5, airTorque: 11.5, grip: 1.1 },
    paint: { light: '#5b8ee8', base: '#1d4fa3', dark: '#10306a' },
    bike: { type: 'race', main: '#1d4fa3', second: '#f4f6f8', stripe: '#a8b2c0', frame: '#2b3038', seat: '#1d2026', rim: '#1d4fa3', fork: '#d8a531', number: '20', decal: 'R1M' },
    rider: raceRider('#1d4fa3', '#f4f6f8', '#7fb3ff', '#1d4fa3', '#f4f6f8', '#b5823c'),
  }),
];
