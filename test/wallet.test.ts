import { describe, expect, it } from 'vitest';
import { fullName, getCar } from '../src/game/car/carData';
import { getFinish } from '../src/game/car/paints';
import { upgradeCost } from '../src/game/car/upgrades';
import { continuePrice } from '../src/game/continues';
import { getLevel } from '../src/game/levels';
import { coinPlaces, Track } from '../src/game/world/track';
import { freshProgress, MAX_BANK } from '../src/net/progress';
import type { RaceProgress, RaceRunClaim } from '../src/net/types';
import { bonusCap, claimValue, coinCap, COIN_REACH, continuesCost, itemsBetween, itemsCost, MAX_CONTINUES, payFor, previewBank, runValue, withoutItems } from '../src/net/wallet';
import { refusedText } from '../src/ui/refused';

const progress = (patch: Partial<RaceProgress>): RaceProgress => ({ ...freshProgress(), ...patch });

const STARTER = 'toyota-corolla-cross';
const COROLLA = 'toyota-corolla';
const PRADO = 'toyota-prado';
const price = (car: string) => getCar(car).cls.price;
const step = (car: string, level: number) => upgradeCost(getCar(car).cls, level);

const claim = (coins: number, bonus = 0): RaceRunClaim => ({
  key: `k${coins}-${bonus}`,
  levelId: 'alps',
  carId: STARTER,
  distance: 500,
  coins,
  bonus,
  reason: 'fuel',
  seconds: 60,
});

describe('what a run can bring', () => {
  const alps = getLevel('alps').track;

  it('lays out the same coins as the road the game drives', () => {
    const track = new Track(alps);
    const places = coinPlaces(alps.seed, alps.length);
    expect(track.coins.map((c) => [c.x, c.value])).toEqual(places.map((c) => [c.x, c.value]));
    expect(places.length).toBeGreaterThan(1000);
  });

  it('counts the coins up to where a run ended, and a little past it', () => {
    const places = coinPlaces(alps.seed, alps.length);
    const upTo = (d: number) => places.filter((c) => c.x <= d + COIN_REACH).reduce((s, c) => s + c.value, 0);
    for (const d of [0, 20, 500, 1234, 8000, 19_999, 50_000]) expect(coinCap(alps, d)).toBe(upTo(d));
    expect(coinCap(alps, 0)).toBe(0);
    // About two thirds of a coin a meter.
    expect(coinCap(alps, 1000)).toBeGreaterThan(400);
    expect(coinCap(alps, 1000)).toBeLessThan(1000);
  });

  it('allows stunt bonuses by the second and by the meter, whichever is less', () => {
    expect(bonusCap(10, 10_000)).toBe(600);
    expect(bonusCap(1000, 200)).toBe(700);
    expect(bonusCap(0, 0)).toBe(0);
    expect(bonusCap(-5, 100)).toBe(0);
  });

  it('counts a run for no more than its road and time allow', () => {
    const cap = coinCap(alps, 1000);
    expect(runValue(alps, 1000, 120, 300, 100)).toBe(400);
    expect(runValue(alps, 1000, 120, 1_000_000, 1_000_000)).toBe(cap + bonusCap(120, 1000));
    expect(runValue(alps, 1000, 120, -50, 2.7)).toBe(2);
  });
});

describe('what carrying a run on costs', () => {
  it('adds up the price of each time, by where the run had ended', () => {
    expect(continuesCost()).toBe(0);
    // At 1.2 km 200 coins, then at 1.9 km 400, then at 3.4 km 1,600.
    expect(continuesCost([1200, 1900, 3400])).toBe(200 + 400 + 1600);
    expect(continuesCost([1200, 1900, 3400])).toBe(continuePrice(1200, 0) + continuePrice(1900, 1) + continuePrice(3400, 2));
  });

  it('can only go on so often: the next time costs more than a wallet holds', () => {
    expect(continuePrice(0, MAX_CONTINUES)).toBeGreaterThan(MAX_BANK);
  });
});

describe('what a save bought', () => {
  it('lists cars, levels, upgrade steps and finishes new in a copy, at the game prices', () => {
    const before = progress({ owned: [STARTER], upgrades: { [STARTER]: { engine: 1 } } });
    const after = progress({
      owned: [STARTER, COROLLA],
      levels: ['alps', 'tokyo'],
      upgrades: { [STARTER]: { engine: 3 } },
      finishes: { [COROLLA]: ['chrome'] },
    });
    const items = itemsBetween(before, after);
    expect(items).toEqual([
      { kind: 'car', car: COROLLA, price: price(COROLLA) },
      { kind: 'level', level: 'tokyo', price: getLevel('tokyo').price },
      { kind: 'upgrade', car: STARTER, upgrade: 'engine', level: 2, price: step(STARTER, 1) },
      { kind: 'upgrade', car: STARTER, upgrade: 'engine', level: 3, price: step(STARTER, 2) },
      { kind: 'finish', car: COROLLA, finish: 'chrome', price: getFinish('chrome').price },
    ]);
    expect(itemsCost(items)).toBe(price(COROLLA) + getLevel('tokyo').price + step(STARTER, 1) + step(STARTER, 2) + getFinish('chrome').price);
    expect(itemsBetween(after, after)).toEqual([]);
    // Nothing is listed for what the copy lacks: a save can't sell anything back.
    expect(itemsBetween(after, before)).toEqual([]);
  });

  it('charges nothing for the free level pick, unless one was used already', () => {
    const picked = progress({ levels: ['alps', 'shiraz'], freeLevel: 'shiraz' });
    expect(itemsBetween(progress({}), picked)).toEqual([]);
    const usedBefore = progress({ levels: ['alps', 'rasht'], freeLevel: 'rasht' });
    expect(itemsBetween(usedBefore, { ...picked, levels: ['alps', 'rasht', 'shiraz'], freeLevel: 'rasht' })).toEqual([
      { kind: 'level', level: 'shiraz', price: getLevel('shiraz').price },
    ]);
  });

  it('pays for cars first, then levels, upgrades and finishes, the cheapest first', () => {
    const items = itemsBetween(progress({}), progress({ owned: [STARTER, COROLLA, PRADO], levels: ['alps', 'tokyo'], finishes: { [STARTER]: ['metallic'] } }));
    const [cheap, dear] = [COROLLA, PRADO].sort((a, b) => price(a) - price(b));
    const enough = price(cheap) + getLevel('tokyo').price + getFinish('metallic').price;
    const { kept, refused, spent } = payFor(enough, items);
    expect(kept.map((i) => i.kind)).toEqual(['car', 'level', 'finish']);
    expect(kept[0]).toMatchObject({ car: cheap });
    expect(refused).toEqual([{ kind: 'car', car: dear, price: price(dear) }]);
    expect(spent).toBe(enough);
    expect(payFor(0, items).kept).toEqual([]);
  });

  it('refuses what needs something refused: a car upgrades and finishes, the steps above a refused one', () => {
    const items = itemsBetween(
      progress({}),
      progress({ owned: [STARTER, PRADO], upgrades: { [PRADO]: { engine: 1 }, [STARTER]: { tires: 2 } }, finishes: { [PRADO]: ['metallic'] } }),
    );
    // Enough for the starter's first tyre step, and the Prado's finish, but neither the Prado nor the second tyre step.
    const bank = step(STARTER, 0) + step(STARTER, 1) - 1;
    expect(getFinish('metallic').price).toBeLessThan(step(STARTER, 1));
    const { kept, refused } = payFor(bank, items);
    expect(kept).toEqual([{ kind: 'upgrade', car: STARTER, upgrade: 'tires', level: 1, price: step(STARTER, 0) }]);
    expect(refused.map((i) => i.kind).sort()).toEqual(['car', 'finish', 'upgrade', 'upgrade']);
  });

  it('takes refused items out of a copy, falling back to the car and level chosen before', () => {
    const before = progress({ selected: STARTER, level: 'alps' });
    const after = progress({
      owned: [STARTER, PRADO],
      selected: PRADO,
      levels: ['alps', 'tokyo'],
      level: 'tokyo',
      upgrades: { [STARTER]: { engine: 3 } },
      paints: { [PRADO]: { color: 'black', finish: 'gloss' } },
    });
    const refused = itemsBetween(before, after).filter((i) => i.kind !== 'upgrade' || i.level === 3);
    const out = withoutItems(after, refused, before);
    expect(out.owned).toEqual([STARTER]);
    expect(out.selected).toBe(STARTER);
    expect(out.levels).toEqual(['alps']);
    expect(out.level).toBe('alps');
    expect(out.upgrades).toEqual({ [STARTER]: { engine: 2 } });
    expect(out.paints).toEqual({});
  });
});

describe('the device preview', () => {
  it('is the server coins, plus runs not counted yet, minus what was bought since', () => {
    const server = progress({ bank: 1000 });
    const local = progress({ owned: [STARTER, COROLLA] });
    expect(previewBank(server, local, [claim(300, 50)], [{ key: 'carried1', coins: 200 }])).toBe(Math.max(0, 1000 + 550 - price(COROLLA)));
    expect(previewBank(server, server, [], [])).toBe(1000);
  });

  it('starts from nothing for a guest, and never shows less than zero', () => {
    expect(previewBank(null, progress({}), [claim(120)], [])).toBe(120);
    expect(previewBank(null, progress({ owned: [STARTER, PRADO] }), [claim(10)], [])).toBe(0);
  });

  it('takes off what a run cost to carry on, and shows only what is still to come of a claim that waits', () => {
    const run = { ...claim(300, 50), continues: [1200] };
    expect(claimValue(run)).toBe(150);
    expect(claimValue({ ...run, left: 40 })).toBe(40);
    // A run that cost more than it brought takes the rest from the balance.
    expect(previewBank(progress({ bank: 1000 }), progress({ bank: 1000 }), [{ ...claim(20), continues: [400] }], [])).toBe(920);
    expect(previewBank(progress({ bank: 1000 }), progress({ bank: 1000 }), [], [{ key: 'carried1', coins: 500, left: 200 }])).toBe(1200);
  });

  it('says what was taken back', () => {
    const level = { kind: 'level', level: 'tokyo', price: 1 } as const;
    const step3 = { kind: 'upgrade', car: STARTER, upgrade: 'engine', level: 3, price: 1 } as const;
    expect(refusedText([level])).toBe("Your account didn't have the coins for Tokyo: taken back");
    const name = fullName(getCar(STARTER));
    expect(refusedText([step3])).toContain(`Engine (${name})`);
    expect(refusedText([{ kind: 'finish', car: STARTER, finish: 'chrome', price: 1 }])).toContain(`Chrome paint (${name})`);
    expect(refusedText([{ kind: 'car', car: PRADO, price: 1 }, level, step3])).toBe(`Your account didn't have the coins for ${fullName(getCar(PRADO))} and 2 more: taken back`);
  });
});
