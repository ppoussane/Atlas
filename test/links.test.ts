import { afterEach, describe, expect, it, vi } from 'vitest';
import { hasTrial, levelLink, readOpenedLink, spendTrial } from '../src/links';
import { takeWelcomeBonus } from '../src/welcome';

/** A device's storage for the test (Node has none). */
function stubStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, String(v)),
    removeItem: (k: string) => store.delete(k),
  });
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('level links', () => {
  it('lead to a level, with the distance a run reached', () => {
    const site = 'https://charehco.ir/jaddeh/';
    expect(levelLink('u12', undefined, site)).toBe('https://charehco.ir/jaddeh/l/u12');
    expect(levelLink('tehran', 1234.7, site)).toBe('https://charehco.ir/jaddeh/l/tehran?d=1234');
    expect(levelLink('alps', 0, 'http://localhost:5199/')).toBe('http://localhost:5199/l/alps');
  });

  it('are read from the address the game opened with', () => {
    const at = (pathname: string, search = '') => readOpenedLink({ pathname, search }, '/jaddeh/');
    expect(at('/jaddeh/l/u12')).toEqual({ levelId: 'u12', distance: null });
    expect(at('/jaddeh/l/tehran/', '?d=1500')).toEqual({ levelId: 'tehran', distance: 1500 });
    for (const bad of ['?d=-3', '?d=abc', '?d=1.5', '?d=99999999']) expect(at('/jaddeh/l/tehran', bad)?.distance).toBeNull();
    for (const other of ['/jaddeh/', '/jaddeh/l/', '/jaddeh/l/a%20b', '/jaddeh/l/u12/more', '/tarkib/l/u12', '/l/u12']) expect(at(other)).toBeNull();
  });
});

describe('the free run from a link', () => {
  it('is one per level on a device', () => {
    stubStorage();
    expect(hasTrial('u12')).toBe(true);
    spendTrial('u12');
    expect(hasTrial('u12')).toBe(false);
    expect(hasTrial('tehran')).toBe(true);
  });

  it("isn't given where the device can't keep track of it", () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(hasTrial('u12')).toBe(false);
  });
});

describe("a guest's welcome bonus", () => {
  it('adds half the coins of the first run that earned some, once per device', () => {
    stubStorage();
    expect(takeWelcomeBonus(0)).toBe(0);
    expect(takeWelcomeBonus(101)).toBe(51);
    expect(takeWelcomeBonus(400)).toBe(0);
  });
});
