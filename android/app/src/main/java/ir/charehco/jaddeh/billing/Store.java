package ir.charehco.jaddeh.billing;

import java.util.List;
import java.util.Map;

/**
 * One app store's billing library: Cafe Bazaar's Poolakey in the bazaar build, Myket's billing client in the myket
 * build (each flavor's Stores.create makes its own, for the game's activity). AtlasBillingPlugin calls one method at a
 * time, on the main thread, and each method answers its callback once. A method connects to the store's app first when
 * it isn't connected.
 */
interface Store {
    /** "bazaar" or "myket", as the game and the server name the stores. */
    String name();

    /** The store's name for players: "Cafe Bazaar" or "Myket". */
    String label();

    /** Connects to the store's app if needed: true when purchases can be made now. Never fails. */
    void connect(Callback<Boolean> done);

    /** The store's own price text for the products it knows, by product id. */
    void prices(List<String> productIds, Callback<Map<String, String>> done);

    /**
     * Opens the store's payment screen for one product, with the developer payload ("atlas:<user id>"). When it fails
     * because an earlier purchase of the product is still owned (paid, not consumed), that purchase is the answer if it
     * was made with the same payload (FailedBuy).
     */
    void buy(String productId, String payload, Callback<StorePurchase> done);

    /** Consumes a purchase so its product can be bought again. */
    void consume(String purchaseToken, Callback<Void> done);

    /** Paid purchases not consumed yet. */
    void purchases(Callback<List<StorePurchase>> done);

    /** Lets go of the store's app (the activity is going away, or a lost connection is made again). */
    void close();
}
