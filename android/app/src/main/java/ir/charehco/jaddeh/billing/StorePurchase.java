package ir.charehco.jaddeh.billing;

import com.getcapacitor.JSObject;

/** A paid purchase: what the game sends to the server (POST /api/race/purchases) before consuming it. */
final class StorePurchase {

    final String productId;
    final String purchaseToken;
    /** The store's order id, or null when it gave none. */
    final String orderId;
    /** The developer payload the purchase was made with ("atlas:<user id>"), or null when the store gave none. */
    final String payload;

    StorePurchase(String productId, String purchaseToken, String orderId, String payload) {
        this.productId = productId;
        this.purchaseToken = purchaseToken;
        this.orderId = orderId == null || orderId.isEmpty() ? null : orderId;
        this.payload = payload == null || payload.isEmpty() ? null : payload;
    }

    /** The game's NativePurchase: { productId, purchaseToken, orderId? }. */
    JSObject toJson() {
        JSObject out = new JSObject();
        out.put("productId", productId);
        out.put("purchaseToken", purchaseToken);
        if (orderId != null) out.put("orderId", orderId);
        return out;
    }
}
