import { afterEach, describe, expect, it, vi } from 'vitest';
import { buyMode, packsOnSale, type AtlasBilling } from '../src/net/coins';
import { COIN_PACKS } from '../src/net/store';
import type { RaceStoreInfo } from '../src/net/types';

/** The store app's native side, as much of it as the shop asks before anything is bought. */
function stubApp(info: AtlasBilling['info']): void {
  vi.stubGlobal('window', { Capacitor: { Plugins: { AtlasBilling: { info } } } });
}

const server = (...stores: RaceStoreInfo['stores']): RaceStoreInfo => ({ packs: [], stores });

afterEach(() => vi.unstubAllGlobals());

describe('the coin shop in a store app', () => {
  it('sells when the server checks purchases from its store', async () => {
    stubApp(async () => ({ store: 'bazaar', ready: true }));
    expect(await buyMode(server('bazaar'))).toEqual({ kind: 'store', store: 'bazaar', ready: true });
  });

  it("knows when the store's own app is missing", async () => {
    stubApp(async () => ({ store: 'bazaar', ready: false }));
    expect(await buyMode(server('bazaar', 'myket'))).toEqual({ kind: 'store', store: 'bazaar', ready: false });
  });

  it('sells nothing while the server has no keys for its store, nor from the test store', async () => {
    stubApp(async () => ({ store: 'bazaar', ready: true }));
    for (const info of [server(), server('myket'), server('test')]) expect(await buyMode(info)).toEqual({ kind: 'closed', offline: false });
  });

  it("sells nothing when the server can't be reached", async () => {
    stubApp(async () => ({ store: 'bazaar', ready: true }));
    expect(await buyMode(null)).toEqual({ kind: 'closed', offline: true });
  });

  it("sells nothing when the app doesn't answer", async () => {
    stubApp(() => Promise.reject(new Error('no answer')));
    expect(await buyMode(server('bazaar'))).toEqual({ kind: 'closed', offline: false });
  });
});

describe('the packs on offer', () => {
  it("are the ones in the store's panel, once the store has answered", () => {
    const prices = { coins_3000: '۲۵۰٬۰۰۰ ریال', coins_8000: '۶۲۰٬۰۰۰ ریال', something_else: '۱٬۰۰۰ ریال' };
    expect(packsOnSale(COIN_PACKS, prices).map((p) => p.id)).toEqual(['coins_3000', 'coins_8000']);
  });

  it("keep a pack whose price the store doesn't write", () => {
    expect(packsOnSale(COIN_PACKS, { coins_3000: '' }).map((p) => p.id)).toEqual(['coins_3000']);
  });

  it('are all of them until then', () => {
    expect(packsOnSale(COIN_PACKS, {})).toEqual(COIN_PACKS);
  });
});

describe('the coin shop on the web', () => {
  it("sells only from a development server's test store", async () => {
    vi.stubGlobal('window', {});
    expect(await buyMode(server('bazaar', 'test'))).toEqual({ kind: 'test' });
    expect(await buyMode(server('bazaar', 'myket'))).toEqual({ kind: 'none' });
    expect(await buyMode(null)).toEqual({ kind: 'none' });
  });
});
