import { describe, expect, it } from 'vitest';
import { BRANDS, CARS } from '../src/game/car/carData';
import { COLORS, FINISHES } from '../src/game/car/paints';
import { STATS, UPGRADES } from '../src/game/car/upgrades';
import { LEVELS } from '../src/game/levels';
import { DEFAULT_SETTINGS, featureOf, GRAVITIES, LEVEL_THEMES, RANGES, SPEED_BUMP_OPTIONS, type UserLevelSettings } from '../src/game/userLevels';
import { STAGES } from '../src/game/world/track';
import { FA_GAME } from '../src/i18n/fa-game';

// The game's content is written in English in its data and shown through t(), so every name and line of it needs
// its Persian in fa-game.ts: new levels, cars, paints or upgrades can't come in without it.

type Text = [where: string, text: string];

/** The texts with no Persian, as "where: text". */
const missing = (texts: Text[]): string[] => texts.filter(([, text]) => !(text in FA_GAME)).map(([where, text]) => `${where}: ${text}`);

const steps = (r: { min: number; max: number; step: number }): number[] =>
  Array.from({ length: Math.round((r.max - r.min) / r.step) + 1 }, (_, i) => Math.round((r.min + i * r.step) * 1000) / 1000);

/** One value of a setting for each different way it changes a level's feature, the other settings left as they start. */
function effects<K extends keyof UserLevelSettings>(key: K, values: readonly UserLevelSettings[K][]): UserLevelSettings[K][] {
  const seen = new Map<string, UserLevelSettings[K]>();
  for (const v of values) {
    const s: UserLevelSettings = { ...DEFAULT_SETTINGS };
    s[key] = v;
    const feature = featureOf(s);
    if (!seen.has(feature)) seen.set(feature, v);
  }
  return [...seen.values()];
}

/** Every feature a player's level can have: what each setting can do, in every combination with the others. */
function playerLevelFeatures(): Set<string> {
  const options: [keyof UserLevelSettings, unknown[]][] = [
    ['gravity', effects('gravity', GRAVITIES.map((g) => g.id))],
    ['hills', effects('hills', steps(RANGES.hills))],
    ['bumps', effects('bumps', steps(RANGES.bumps))],
    ['waves', effects('waves', steps(RANGES.waves))],
    ['climb', effects('climb', steps(RANGES.climb))],
    ['mud', effects('mud', [false, true])],
    ['bridges', effects('bridges', [false, true])],
    ['speedBumps', effects('speedBumps', SPEED_BUMP_OPTIONS)],
  ];
  let all: Record<string, unknown>[] = [{}];
  for (const [key, values] of options) all = all.flatMap((s) => values.map((v) => ({ ...s, [key]: v })));
  return new Set(all.map((s) => featureOf({ ...DEFAULT_SETTINGS, ...s })));
}

describe('Persian for the game content', () => {
  it('has every level: its name, where it is and what makes it different', () => {
    const texts = LEVELS.flatMap((l): Text[] => [
      [`level ${l.id}`, l.name],
      [`level ${l.id} place`, l.place],
      [`level ${l.id} feature`, l.feature],
    ]);
    expect(missing(texts)).toEqual([]);
  });

  it("has every place a level can be in (a player's level shows it as its place)", () => {
    const themes = [...LEVEL_THEMES, ...LEVELS.map((l) => l.theme)];
    expect(missing(themes.map((th): Text => [`theme ${th.id}`, th.name]))).toEqual([]);
  });

  it("has the level editor's gravities, and every feature a player's level can have", () => {
    expect(missing(GRAVITIES.map((g): Text => [`gravity ${g.id}`, g.name]))).toEqual([]);
    const features = playerLevelFeatures();
    expect(features.size).toBeGreaterThan(100); // the combinations really were tried
    expect(missing([...features].map((f): Text => ["player's level feature", f]))).toEqual([]);
  });

  it('has every brand, where it comes from, and every model and the kind of vehicle it is', () => {
    const texts: Text[] = [
      ...BRANDS.flatMap((b): Text[] => [
        [`brand ${b.id}`, b.name],
        [`brand ${b.id} country`, b.country],
      ]),
      ...CARS.flatMap((c): Text[] => [
        [`${c.cls.id} model`, c.body.name],
        [`${c.cls.id} segment`, c.segment],
        [`${c.cls.id} class`, c.cls.name],
      ]),
    ];
    expect(missing(texts)).toEqual([]);
  });

  it("has every upgrade and the garage's stat bars", () => {
    const texts: Text[] = [
      ...UPGRADES.flatMap((u): Text[] => [
        [`upgrade ${u.id}`, u.name],
        [`upgrade ${u.id} description`, u.desc],
      ]),
      ...STATS.map((s): Text => [`stat ${s.id}`, s.name]),
    ];
    expect(missing(texts)).toEqual([]);
  });

  it('has every paint finish and colour', () => {
    const texts: Text[] = [
      ...FINISHES.flatMap((f): Text[] => [
        [`finish ${f.id}`, f.name],
        [`finish ${f.id} description`, f.desc],
      ]),
      ...COLORS.map((c): Text => [`colour ${c.id}`, c.name]),
    ];
    expect(missing(texts)).toEqual([]);
  });

  it('has the message for every stage of the road the race reaches', () => {
    // RaceScene says "<stage> hills ahead" as the road gets harder (not at the first stage: that's the start).
    expect(missing(STAGES.slice(1).map((s): Text => [`stage ${s.name}`, `${s.name} hills ahead`]))).toEqual([]);
  });

  it('writes the Persian in Persian letters and digits', () => {
    const western = Object.entries(FA_GAME).filter(([, fa]) => /[0-9]/.test(fa));
    expect(western).toEqual([]);
    const latin = Object.entries(FA_GAME).filter(([, fa]) => /[A-Za-z]/.test(fa.replace(/\{\w+\}/g, '')));
    expect(latin).toEqual([]);
  });
});
