import { describe, expect, it } from 'vitest';
import { addGuest, afterSave, cleanProgress, freshProgress, isFresh, MAX_BANK, mergeSave, sameProgress, takeSave } from '../src/net/progress';
import type { RaceProgress } from '../src/net/types';

const progress = (patch: Partial<RaceProgress>): RaceProgress => ({ ...freshProgress(), ...patch });

const STARTER = 'toyota-corolla-cross';
const COROLLA = 'toyota-corolla';
const PRADO = 'toyota-prado';

describe('cleanProgress', () => {
  it('turns anything into a fresh save', () => {
    for (const raw of [null, undefined, 42, 'x', [], {}]) expect(cleanProgress(raw)).toEqual(freshProgress());
    expect(isFresh(cleanProgress(null))).toBe(true);
    expect(freshProgress().freeLevel).toBeNull();
  });

  it('keeps known cars, levels, upgrades and bests, and drops the rest', () => {
    const p = cleanProgress({
      bank: 1234.9,
      selected: COROLLA,
      owned: [COROLLA, 'hovercraft', 7, COROLLA, 'ducati-panigale-v4'],
      upgrades: { [COROLLA]: { engine: 3, tires: 99, wings: 4, fuel: -2 }, [PRADO]: { engine: 2 }, __proto__: { engine: 1 } },
      level: 'tokyo',
      levels: ['tokyo', 'moon', 'rasht'],
      levelBest: { alps: 1950.7, tokyo: -5, moon: 300, rio: 'far', shiraz: 420 },
    });
    expect(p).toEqual({
      bank: 1234,
      selected: COROLLA,
      owned: [STARTER, COROLLA, 'ducati-panigale-v4'],
      upgrades: { [COROLLA]: { engine: 3, tires: 8 } },
      level: 'tokyo',
      levels: ['alps', 'tokyo', 'rasht'],
      freeLevel: null,
      levelBest: { alps: 1950, shiraz: 420 },
      paints: {},
      finishes: {},
    });
  });

  it('keeps paint jobs on owned vehicles only, in finishes bought for them', () => {
    const p = cleanProgress({
      owned: [COROLLA],
      finishes: { [COROLLA]: ['metallic', 'gloss', 'glitter', 'metallic'], [PRADO]: ['chrome'], sedan: ['matte'] },
      paints: {
        [COROLLA]: { color: 'red', finish: 'metallic' },
        [PRADO]: { color: 'blue', finish: 'gloss' },
        [STARTER]: { color: 'teal', finish: 'chrome' },
      },
    });
    // Gloss comes with every vehicle, so it isn't stored; the old id 'sedan' is the Corolla.
    expect(p.finishes).toEqual({ [COROLLA]: ['metallic', 'matte'] });
    // The Prado isn't owned, and the starter car has no chrome.
    expect(p.paints).toEqual({ [COROLLA]: { color: 'red', finish: 'metallic' } });
    expect(isFresh(p)).toBe(false);
  });

  it('drops unknown colours, and the factory paint (that is no paint job)', () => {
    const p = cleanProgress({
      paints: { [STARTER]: { color: 'factory', finish: 'gloss' } },
    });
    expect(p.paints).toEqual({});
    expect(cleanProgress({ paints: { [STARTER]: { color: 'tartan', finish: 'gloss' } } }).paints).toEqual({});
    expect(cleanProgress({ paints: { [STARTER]: { color: 'gold', finish: 'gloss' } } }).paints).toEqual({ [STARTER]: { color: 'gold', finish: 'gloss' } });
    expect(cleanProgress({ paints: { [STARTER]: 'red' } }).paints).toEqual({});
  });

  it('falls back to the starter car and first level when the selection is not unlocked', () => {
    const p = cleanProgress({ selected: 'mercedes-g-class', level: 'sky', bank: 1e12 });
    expect(p.selected).toBe(STARTER);
    expect(p.level).toBe('alps');
    expect(p.bank).toBe(MAX_BANK);
  });

  it('reads a save from the first prototype', () => {
    const old = { best: 1237, bank: 971, muted: false, selected: 'sedan', owned: ['crossover', 'sedan'], upgrades: {}, level: 'alps', levels: ['alps'], levelBest: { alps: 1950 } };
    expect(cleanProgress(old)).toEqual(progress({ bank: 971, selected: COROLLA, owned: [STARTER, COROLLA], levelBest: { alps: 1950 } }));
  });

  it('turns the first cars into the Toyotas they became, upgrades included', () => {
    const p = cleanProgress({
      selected: 'bigsuv',
      owned: ['crossover', 'sedan', 'suv', 'bigsuv'],
      upgrades: { crossover: { engine: 2 }, suv: { tires: 3 }, [PRADO]: { tires: 5, fuel: 1 }, bigsuv: { body: 8 } },
    });
    expect(p.owned).toEqual([STARTER, COROLLA, PRADO, 'toyota-lc300']);
    expect(p.selected).toBe('toyota-lc300');
    // An old and a new copy of the same car's upgrades: the higher level of each wins.
    expect(p.upgrades).toEqual({ [STARTER]: { engine: 2 }, [PRADO]: { tires: 5, fuel: 1 }, 'toyota-lc300': { body: 8 } });
  });

  it('keeps the free level pick, which also unlocks that level', () => {
    expect(cleanProgress({ freeLevel: 'isfahan' })).toMatchObject({ freeLevel: 'isfahan', levels: ['alps', 'isfahan'] });
    // Unknown levels and the first level (free anyway) don't count as a pick.
    expect(cleanProgress({ freeLevel: 'moon' }).freeLevel).toBeNull();
    expect(cleanProgress({ freeLevel: 'alps' }).freeLevel).toBeNull();
    expect(cleanProgress({ freeLevel: 7 }).freeLevel).toBeNull();
    expect(isFresh(cleanProgress({ freeLevel: 'tehran' }))).toBe(false);
  });
});

describe('merging', () => {
  it('adds a guest save to an account: every purchase stays, with the account coins (the guest runs count on the server)', () => {
    const account = progress({ bank: 500, owned: [STARTER, PRADO], upgrades: { [STARTER]: { engine: 2, body: 1 } }, levels: ['alps', 'rio'], levelBest: { alps: 800, rio: 300 } });
    const guest = progress({ bank: 300, selected: COROLLA, owned: [STARTER, COROLLA], upgrades: { [STARTER]: { engine: 4 } }, level: 'tokyo', levels: ['alps', 'tokyo'], levelBest: { alps: 1200 } });
    const merged = addGuest(account, guest);
    expect(merged.bank).toBe(500);
    expect(merged.owned.sort()).toEqual([PRADO, COROLLA, STARTER].sort());
    expect(merged.levels.sort()).toEqual(['alps', 'rio', 'tokyo']);
    expect(merged.upgrades).toEqual({ [STARTER]: { engine: 4, body: 1 } });
    expect(merged.levelBest).toEqual({ alps: 1200, rio: 300 });
    // The guest was just playing, so their car and level stay selected.
    expect(merged.selected).toBe(COROLLA);
    expect(merged.level).toBe('tokyo');
  });

  it('keeps the finishes bought on either, and this device paint jobs first', () => {
    const account = progress({
      owned: [STARTER, PRADO],
      finishes: { [PRADO]: ['matte'], [STARTER]: ['pearl'] },
      paints: { [PRADO]: { color: 'black', finish: 'matte' }, [STARTER]: { color: 'red', finish: 'pearl' } },
    });
    const guest = progress({ owned: [STARTER], finishes: { [STARTER]: ['chrome'] }, paints: { [STARTER]: { color: 'silver', finish: 'chrome' } } });
    const merged = addGuest(account, guest);
    expect(merged.finishes[PRADO]).toEqual(['matte']);
    expect([...merged.finishes[STARTER]].sort()).toEqual(['chrome', 'pearl']);
    expect(merged.paints).toEqual({ [PRADO]: { color: 'black', finish: 'matte' }, [STARTER]: { color: 'silver', finish: 'chrome' } });
  });

  it('merges this device changes into a copy another device saved: both purchases stay, with the server coins', () => {
    const local = progress({ bank: 1400, levelBest: { alps: 900 } });
    // The other device spent 800 on the Corolla.
    const server = progress({ bank: 200, owned: [STARTER, COROLLA], selected: COROLLA, levelBest: { alps: 700 } });
    const merged = mergeSave(server, local);
    expect(merged.bank).toBe(200);
    expect(merged.owned.sort()).toEqual([STARTER, COROLLA].sort());
    expect(merged.levelBest).toEqual({ alps: 900 });
    // This device's choices win: it is the one being played.
    expect(merged.selected).toBe(STARTER);
  });

  it('merges a copy from an older game version, with the first cars ids', () => {
    const server = progress({ bank: 100, owned: [STARTER, PRADO] });
    const old = { ...freshProgress(), bank: 300, owned: ['crossover', 'sedan'], selected: 'sedan', upgrades: { sedan: { engine: 2 } } };
    const merged = mergeSave(server, old as RaceProgress);
    expect(merged.owned.sort()).toEqual([COROLLA, STARTER, PRADO].sort());
    expect(merged.selected).toBe(COROLLA);
    expect(merged.upgrades).toEqual({ [COROLLA]: { engine: 2 } });
  });

  it('keeps a free level picked on either device, and the server pick when both picked one', () => {
    const picked = progress({ levels: ['alps', 'shiraz'], freeLevel: 'shiraz' });
    expect(addGuest(progress({}), picked).freeLevel).toBe('shiraz');
    expect(mergeSave(picked, progress({ bank: 50 })).freeLevel).toBe('shiraz');
    expect(mergeSave(progress({}), picked).freeLevel).toBe('shiraz');
    // Two picks made apart: the one the server had stays, and the other level is locked again (nobody chose to pay for it).
    const both = mergeSave(progress({ levels: ['alps', 'rasht'], freeLevel: 'rasht' }), { ...picked, level: 'shiraz' });
    expect(both.freeLevel).toBe('rasht');
    expect(both.levels.sort()).toEqual(['alps', 'rasht']);
    expect(both.level).toBe('alps');
    // Unless the server has that level already: bought on another device.
    expect(mergeSave(progress({ levels: ['alps', 'rasht', 'shiraz'], freeLevel: 'rasht' }), picked).levels.sort()).toEqual(['alps', 'rasht', 'shiraz']);
  });

  it('takes a save in on the server: nothing can be sold back, and a paint job taken off is gone', () => {
    const stored = progress({
      bank: 700,
      owned: [STARTER, PRADO],
      upgrades: { [PRADO]: { engine: 3 } },
      paints: { [PRADO]: { color: 'black', finish: 'gloss' }, [STARTER]: { color: 'silver', finish: 'gloss' } },
    });
    const taken = takeSave(stored, progress({ bank: 1_000_000, paints: { [STARTER]: { color: 'black', finish: 'gloss' } } }));
    expect(taken.bank).toBe(700);
    expect(taken.owned.sort()).toEqual([STARTER, PRADO].sort());
    expect(taken.upgrades).toEqual({ [PRADO]: { engine: 3 } });
    expect(taken.paints).toEqual({ [STARTER]: { color: 'black', finish: 'gloss' } });
  });

  it('takes the server answer to a save when nothing changed meanwhile', () => {
    const sent = progress({ bank: 300, owned: [STARTER, COROLLA, PRADO], selected: PRADO });
    // The server could pay for the Corolla, not the Prado.
    const saved = progress({ bank: 700, owned: [STARTER, COROLLA], selected: STARTER });
    expect(afterSave(saved, sent, sent)).toEqual(cleanProgress(saved));
  });

  it('keeps what changed while a save was on its way, on top of the server answer', () => {
    const sent = progress({ bank: 1000, owned: [STARTER, COROLLA, PRADO] });
    // The server counted fewer coins than the device showed, and refused the Prado.
    const saved = progress({ bank: 900, owned: [STARTER, COROLLA] });
    // Meanwhile: an engine upgrade (400 coins) and a new best on the Alps.
    const now = progress({ bank: 600, owned: [STARTER, COROLLA, PRADO], upgrades: { [COROLLA]: { engine: 1 } }, levelBest: { alps: 500 } });
    const next = afterSave(saved, sent, now);
    expect(next.bank).toBe(500);
    expect(next.owned.sort()).toEqual([STARTER, COROLLA].sort());
    expect(next.upgrades).toEqual({ [COROLLA]: { engine: 1 } });
    expect(next.levelBest).toEqual({ alps: 500 });
  });

  it('goes back to the car and level the server kept when the one chosen was refused', () => {
    const sent = progress({ owned: [STARTER, PRADO], selected: PRADO, levels: ['alps', 'tokyo'], level: 'tokyo' });
    const saved = progress({ bank: 50, owned: [STARTER], selected: STARTER });
    const next = afterSave(saved, sent, { ...sent, levelBest: { alps: 900 } });
    expect(next).toMatchObject({ owned: [STARTER], selected: STARTER, levels: ['alps'], level: 'alps', levelBest: { alps: 900 } });
  });

  it('compares saves without caring about list order', () => {
    expect(sameProgress(progress({ owned: [COROLLA, STARTER] }), progress({ owned: [STARTER, COROLLA] }))).toBe(true);
    expect(sameProgress(progress({ bank: 1 }), progress({ bank: 2 }))).toBe(false);
    expect(sameProgress(progress({ freeLevel: 'rasht', levels: ['alps', 'rasht'] }), progress({ levels: ['alps', 'rasht'] }))).toBe(false);
  });
});
