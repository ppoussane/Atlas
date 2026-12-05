import Phaser from 'phaser';
import { meterTexture } from '../art/textures';
import { drawBikeBody, drawBikeWheel, drawForkLower, drawSwingarm, forkGeometry, LOWER, swingarmGeometry } from './bikeDraw';
import type { VehicleBody } from './carData';
import { drawBody, drawCarWheel, drawUnder } from './carDraw';

// Turns a vehicle into Phaser textures: a car is an underbody, a wheel and a body; a motorcycle is a body (with
// its rider), a wheel, a swingarm and the lower fork tubes, which move with the suspension. Later, an
// admin-uploaded picture replaces the "body" texture; wheel positions and the collision hull still come from data.

export interface CarTextures {
  body: string;
  wheel: string;
  under?: string;
  swingarm?: string;
  fork?: string;
}

export function makeCarTextures(scene: Phaser.Scene, def: VehicleBody, texScale: number): CarTextures {
  const pad = 0.06;
  const { left, top, right, bottom } = def.art;
  const w = right - left + pad * 2;
  const h = bottom - top + pad * 2;
  const d = (def.wheelRadius + 0.03) * 2;
  // A repainted vehicle gets its own textures ('car-bmw-x5-red-metallic'); the factory paint keeps the plain names.
  const id = def.paintKey ? `${def.id}-${def.paintKey}` : def.id;
  if (def.kind === 'bike') {
    const keys = { body: `bike-${id}`, wheel: `bike-${id}-wheel`, swingarm: `bike-${id}-arm`, fork: `bike-${id}-fork` };
    meterTexture(scene, keys.body, w, h, -left + pad, -top + pad, texScale, (c) => drawBikeBody(c, def));
    meterTexture(scene, keys.wheel, d, d, d / 2, d / 2, texScale, (c) => drawBikeWheel(c, def));
    const arm = swingarmGeometry(def).len;
    meterTexture(scene, keys.swingarm, arm + 0.26, 0.3, 0.1, 0.15, texScale, (c) => drawSwingarm(c, def, arm));
    const fork = forkGeometry(def).len;
    const fh = fork * LOWER + 0.2;
    meterTexture(scene, keys.fork, d, fh, d / 2, fh - 0.1, texScale, (c) => drawForkLower(c, def, fork));
    return keys;
  }
  const keys = { body: `car-${id}`, under: `car-${def.id}-under`, wheel: `car-${def.id}-wheel` };
  meterTexture(scene, keys.body, w, h, -left + pad, -top + pad, texScale, (c) => drawBody(c, def));
  meterTexture(scene, keys.under, w, h, -left + pad, -top + pad, texScale, (c) => drawUnder(c, def));
  meterTexture(scene, keys.wheel, d, d, d / 2, d / 2, texScale, (c) => drawCarWheel(c, def));
  return keys;
}
