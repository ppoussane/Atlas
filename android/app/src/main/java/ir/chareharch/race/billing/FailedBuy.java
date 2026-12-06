package ir.chareharch.race.billing;

import java.util.List;

/**
 * A failed purchase may still be paid for. A store won't sell a pack again while an earlier purchase of it isn't
 * consumed (the app closed before the server counted it), so after a failure the stores look at what's owned: an earlier
 * purchase of the same pack, made by this player, is handed back so the game can claim it and consume it.
 */
final class FailedBuy {

    private FailedBuy() {}

    /**
     * Answers a failed purchase of productId with payload: with the owned purchase of the same pack and payload, or with
     * ownedElsewhere when the pack is owned for another account, or with the failure.
     */
    static void answer(List<StorePurchase> owned, String productId, String payload, StoreError failure, Callback<StorePurchase> done) {
        boolean elsewhere = false;
        for (StorePurchase purchase : owned) {
            if (!productId.equals(purchase.productId)) continue;
            if (payload.equals(purchase.payload)) {
                done.ok(purchase);
                return;
            }
            elsewhere = true;
        }
        done.fail(elsewhere ? StoreError.ownedElsewhere() : failure);
    }
}
