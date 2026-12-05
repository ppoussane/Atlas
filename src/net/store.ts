// Coin packs sold for money: in-app products in the Android app from Cafe Bazaar and Myket, with the same
// product ids in both stores' developer panels. The stores set the real prices (the app shows theirs); the
// prices here are what the menus show before the store answers. Shared by the game and the server.

export type CoinStore = 'bazaar' | 'myket' | 'test';

export interface CoinPack {
  /** The product id (SKU) in the store panels. */
  id: string;
  coins: number;
  /** Percent extra compared with the smallest pack's rate, shown as a ribbon (0: none). */
  bonus: number;
  /** Shown before the store's own price is known, in Toman. */
  priceToman: number;
  tag?: 'popular' | 'best';
}

export const COIN_PACKS: CoinPack[] = [
  { id: 'coins_3000', coins: 3_000, bonus: 0, priceToman: 25_000 },
  { id: 'coins_8000', coins: 8_000, bonus: 7, priceToman: 62_000 },
  { id: 'coins_20000', coins: 20_000, bonus: 20, priceToman: 129_000, tag: 'popular' },
  { id: 'coins_50000', coins: 50_000, bonus: 33, priceToman: 279_000 },
  { id: 'coins_120000', coins: 120_000, bonus: 50, priceToman: 499_000, tag: 'best' },
];

export const findPack = (id: string): CoinPack | null => COIN_PACKS.find((p) => p.id === id) ?? null;

export const STORE_NAMES: Record<CoinStore, string> = { bazaar: 'Cafe Bazaar', myket: 'Myket', test: 'Test store' };

/**
 * The developer payload the app sends with a purchase (Poolakey's payload, Myket's developerPayload): the
 * server only counts a purchase for the account it was made by.
 */
export const purchasePayload = (userId: number): string => `atlas:${userId}`;
