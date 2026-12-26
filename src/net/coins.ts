// Buying coins with money. The Android app reaches its store's billing library (Cafe Bazaar's Poolakey or
// Myket's billing client: one build per store) through a small native plugin, AtlasBilling (see "Coins for money"
// in the README). The app buys a pack, the server checks the purchase with the store and adds the coins to the
// player's saved progress, and the app then consumes the purchase so the pack can be bought again. The web game
// has no store: it shows the packs, and in development it can use the server's test store.

import { t } from '../i18n';
import { purchasePayload, type CoinPack, type CoinStore } from './store';
import { api, ApiFailure } from './api';
import { currentAccount } from './session';
import { takeServerSave } from './sync';
import type { RacePurchaseResult, RaceStoreInfo } from './types';

export interface NativePurchase {
  productId: string;
  purchaseToken: string;
  orderId?: string;
}

/** The native side of the Android app (a Capacitor plugin). */
export interface AtlasBilling {
  /** The store this build sells through, and whether its app is there to pay with. */
  info(): Promise<{ store: 'bazaar' | 'myket'; ready: boolean }>;
  /** The store's prices, as it writes them ("۲۵٬۰۰۰ تومان"), by product id: only of the products its panel has. */
  prices?(opts: { productIds: string[] }): Promise<{ prices: Record<string, string> }>;
  /** Opens the store's payment screen. Rejects with code "cancelled" when the player backs out. */
  buy(opts: { productId: string; payload: string }): Promise<NativePurchase>;
  /** Marks a purchase as used, so the pack can be bought again. */
  consume(opts: { purchaseToken: string }): Promise<void>;
  /** Paid purchases not consumed yet: their coins may not have been added (the app closed mid-way, say). */
  pending(): Promise<{ purchases: NativePurchase[] }>;
}

export function billing(): AtlasBilling | null {
  const w = window as unknown as { Capacitor?: { Plugins?: { AtlasBilling?: AtlasBilling } } };
  return w.Capacitor?.Plugins?.AtlasBilling ?? null;
}

/**
 * How coins can be bought here: in a store's app, from the server's test store, or not at all (the web game). In a store's
 * app nothing is sold (`closed`) while the server can't check that store's purchases, or can't be reached (`offline`):
 * nobody should pay for coins that don't come.
 */
export type BuyMode = { kind: 'store'; store: 'bazaar' | 'myket'; ready: boolean } | { kind: 'closed'; offline: boolean } | { kind: 'test' } | { kind: 'none' };

export async function buyMode(info: RaceStoreInfo | null): Promise<BuyMode> {
  const native = billing();
  if (native) {
    try {
      const { store, ready } = await native.info();
      return info?.stores.includes(store) ? { kind: 'store', store, ready } : { kind: 'closed', offline: !info };
    } catch {
      return { kind: 'closed', offline: false };
    }
  }
  return info?.stores.includes('test') ? { kind: 'test' } : { kind: 'none' };
}

/**
 * The packs to offer, given the store's prices ({} until it answers). A store only sells the products its panel has, so a pack
 * it doesn't know isn't shown: Bazaar, for one, lets a new developer make products up to 1,000,000 Rial and no dearer.
 */
export function packsOnSale(packs: CoinPack[], prices: Record<string, string>): CoinPack[] {
  return Object.keys(prices).length > 0 ? packs.filter((p) => p.id in prices) : packs;
}

export class PurchaseCancelled extends Error {}

/** Sends a store purchase to the server, then consumes it once the coins are in (or were already). */
async function claim(store: CoinStore, p: NativePurchase): Promise<RacePurchaseResult> {
  const res = await api.purchase({ store, productId: p.productId, purchaseToken: p.purchaseToken, ...(p.orderId ? { orderId: p.orderId } : {}) });
  takeServerSave(res.save);
  // If this fails, the purchase is sent again next time (recoverPurchases): the server counts it once.
  await billing()
    ?.consume({ purchaseToken: p.purchaseToken })
    .catch(() => undefined);
  return res;
}

/**
 * Buys a coin pack for the signed-in player and returns the server's answer (its save is taken in already).
 * Throws PurchaseCancelled when the player backs out of the store's payment screen.
 */
export async function buyPack(pack: CoinPack, mode: BuyMode): Promise<RacePurchaseResult> {
  const account = currentAccount();
  if (!account) throw new Error(t('Sign in first: coins you buy are kept in your account.'));
  if (mode.kind === 'test') {
    const token = `test-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    const res = await api.purchase({ store: 'test', productId: pack.id, purchaseToken: token });
    takeServerSave(res.save);
    return res;
  }
  const native = billing();
  if (mode.kind !== 'store' || !native) throw new Error(t('Coins are sold in the Android app, from Cafe Bazaar or Myket.'));
  let bought: NativePurchase;
  try {
    bought = await native.buy({ productId: pack.id, payload: purchasePayload(account.user.id) });
  } catch (e) {
    const code = (e as { code?: string }).code;
    if (code === 'cancelled') throw new PurchaseCancelled();
    throw new Error((e as Error).message || t("The store couldn't finish the purchase."));
  }
  return claim(mode.store, bought);
}

/**
 * Sends purchases that were paid for but never counted (the app closed, or the store couldn't be asked) to the
 * server again. Returns the coins added.
 */
export async function recoverPurchases(): Promise<number> {
  const native = billing();
  if (!native || !currentAccount()) return 0;
  let added = 0;
  try {
    const { store } = await native.info();
    const { purchases } = await native.pending();
    for (const p of purchases) {
      try {
        added += (await claim(store, p)).coins;
      } catch (e) {
        // Made for another account (it's theirs to claim), or the store can't say yet: leave it for later.
        if (e instanceof ApiFailure && (e.code === 'purchase_used' || e.code === 'purchase_invalid')) continue;
        break;
      }
    }
  } catch {
    // The store's app isn't there: nothing to recover now.
  }
  return added;
}
