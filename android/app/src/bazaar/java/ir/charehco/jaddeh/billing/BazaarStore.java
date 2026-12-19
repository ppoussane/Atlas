package ir.charehco.jaddeh.billing;

import android.util.Log;
import androidx.appcompat.app.AppCompatActivity;
import ir.cafebazaar.poolakey.Connection;
import ir.cafebazaar.poolakey.Payment;
import ir.cafebazaar.poolakey.config.PaymentConfiguration;
import ir.cafebazaar.poolakey.config.SecurityCheck;
import ir.cafebazaar.poolakey.entity.PurchaseInfo;
import ir.cafebazaar.poolakey.entity.PurchaseState;
import ir.cafebazaar.poolakey.entity.SkuDetails;
import ir.cafebazaar.poolakey.request.PurchaseRequest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import kotlin.Unit;

/**
 * Cafe Bazaar, through Poolakey (github.com/cafebazaar/Poolakey). Purchases aren't checked on the phone
 * (SecurityCheck.Disable, as Bazaar recommends): the server checks each one with Bazaar's API before adding coins.
 * Poolakey answers on the main thread.
 */
final class BazaarStore implements Store {

    private static final String TAG = AtlasBillingPlugin.TAG;
    private static final String LABEL = "Cafe Bazaar";

    private final AppCompatActivity activity;
    /** A new one for each connection: a Payment whose connection broke can't make another. */
    private Payment payment;
    /** Poolakey keeps only a weak reference to a connection's callbacks: holding the connection keeps them alive. */
    private Connection connection;
    private boolean connected;
    /** The purchase whose payment screen is open. */
    private Callback<StorePurchase> buying;

    BazaarStore(AppCompatActivity activity) {
        this.activity = activity;
    }

    @Override
    public String name() {
        return "bazaar";
    }

    @Override
    public String label() {
        return LABEL;
    }

    @Override
    public void connect(Callback<Boolean> done) {
        if (connected) {
            done.ok(true);
            return;
        }
        close();
        // No subscriptions here: without this, Poolakey refuses to connect where Bazaar can't sell them.
        Payment attempt = new Payment(activity, new PaymentConfiguration(SecurityCheck.Disable.INSTANCE, false));
        payment = attempt;
        boolean[] answered = {false};
        // Bazaar missing: connectionFailed comes at once, before connect returns.
        connection = attempt.connect(callbacks -> {
            callbacks.connectionSucceed(() -> {
                if (payment == attempt) connected = true;
                if (!answered[0]) {
                    answered[0] = true;
                    done.ok(payment == attempt);
                }
                return Unit.INSTANCE;
            });
            callbacks.connectionFailed(error -> {
                Log.w(TAG, "Couldn't connect to Cafe Bazaar", error);
                broke(attempt);
                if (!answered[0]) {
                    answered[0] = true;
                    done.ok(false);
                }
                return Unit.INSTANCE;
            });
            callbacks.disconnected(() -> {
                broke(attempt);
                if (!answered[0]) {
                    answered[0] = true;
                    done.ok(false);
                }
                return Unit.INSTANCE;
            });
            return Unit.INSTANCE;
        });
    }

    @Override
    public void prices(List<String> productIds, Callback<Map<String, String>> done) {
        whenConnected(done, () -> payment.getInAppSkuDetails(productIds, callbacks -> {
            callbacks.getSkuDetailsSucceed(details -> {
                Map<String, String> prices = new HashMap<>();
                for (SkuDetails sku : details) {
                    if (!sku.getPrice().isEmpty()) prices.put(sku.getSku(), sku.getPrice());
                }
                done.ok(prices);
                return Unit.INSTANCE;
            });
            callbacks.getSkuDetailsFailed(error -> {
                Log.w(TAG, "Cafe Bazaar sent no prices", error);
                done.fail(StoreError.failed(LABEL));
                return Unit.INSTANCE;
            });
            return Unit.INSTANCE;
        }));
    }

    @Override
    public void buy(String productId, String payload, Callback<StorePurchase> done) {
        whenConnected(done, () -> {
            buying = done;
            PurchaseRequest request = new PurchaseRequest(productId, payload, null);
            payment.purchaseProduct(activity.getActivityResultRegistry(), request, callbacks -> {
                callbacks.purchaseFlowBegan(() -> Unit.INSTANCE);
                callbacks.purchaseSucceed(info -> {
                    if (takeBuying(done)) done.ok(purchase(info));
                    return Unit.INSTANCE;
                });
                callbacks.purchaseCanceled(() -> {
                    if (takeBuying(done)) done.fail(StoreError.cancelled());
                    return Unit.INSTANCE;
                });
                callbacks.purchaseFailed(error -> {
                    afterFailure(productId, payload, error, done);
                    return Unit.INSTANCE;
                });
                callbacks.failedToBeginFlow(error -> {
                    afterFailure(productId, payload, error, done);
                    return Unit.INSTANCE;
                });
                return Unit.INSTANCE;
            });
        });
    }

    @Override
    public void consume(String purchaseToken, Callback<Void> done) {
        whenConnected(done, () -> payment.consumeProduct(purchaseToken, callbacks -> {
            callbacks.consumeSucceed(() -> {
                done.ok(null);
                return Unit.INSTANCE;
            });
            callbacks.consumeFailed(error -> {
                Log.w(TAG, "Cafe Bazaar didn't consume a purchase", error);
                done.fail(StoreError.failed(LABEL));
                return Unit.INSTANCE;
            });
            return Unit.INSTANCE;
        }));
    }

    @Override
    public void purchases(Callback<List<StorePurchase>> done) {
        whenConnected(done, () -> owned(done));
    }

    @Override
    public void close() {
        Connection old = connection;
        payment = null;
        connection = null;
        connected = false;
        failBuying(StoreError.lost(LABEL));
        if (old != null) {
            try {
                old.disconnect();
            } catch (RuntimeException e) {
                Log.w(TAG, "Couldn't disconnect from Cafe Bazaar", e);
            }
        }
    }

    /** Paid purchases not consumed yet. Needs the connection. */
    private void owned(Callback<List<StorePurchase>> done) {
        payment.getPurchasedProducts(callbacks -> {
            callbacks.querySucceed(list -> {
                List<StorePurchase> paid = new ArrayList<>();
                for (PurchaseInfo info : list) {
                    if (info.getPurchaseState() == PurchaseState.PURCHASED) paid.add(purchase(info));
                }
                done.ok(paid);
                return Unit.INSTANCE;
            });
            callbacks.queryFailed(error -> {
                Log.w(TAG, "Cafe Bazaar didn't list the purchases", error);
                done.fail(StoreError.failed(LABEL));
                return Unit.INSTANCE;
            });
            return Unit.INSTANCE;
        });
    }

    /** After a failed purchase: an earlier purchase of the pack may be what's in the way (FailedBuy). */
    private void afterFailure(String productId, String payload, Throwable error, Callback<StorePurchase> done) {
        if (buying != done) return;
        Log.w(TAG, "Cafe Bazaar purchase of " + productId + " failed", error);
        if (!connected) {
            if (takeBuying(done)) done.fail(StoreError.failed(LABEL));
            return;
        }
        owned(new Callback<List<StorePurchase>>() {
            @Override
            public void ok(List<StorePurchase> owned) {
                if (takeBuying(done)) FailedBuy.answer(owned, productId, payload, StoreError.failed(LABEL), done);
            }

            @Override
            public void fail(StoreError ignored) {
                if (takeBuying(done)) done.fail(StoreError.failed(LABEL));
            }
        });
    }

    /** Ends the open purchase if it's this one: false when it ended already (the connection broke meanwhile). */
    private boolean takeBuying(Callback<StorePurchase> done) {
        if (buying != done) return false;
        buying = null;
        return true;
    }

    private void failBuying(StoreError error) {
        Callback<StorePurchase> open = buying;
        buying = null;
        if (open != null) open.fail(error);
    }

    /** The connection made by attempt broke, or never came. */
    private void broke(Payment attempt) {
        if (payment != attempt) return;
        connected = false;
        // The payment screen's answer comes through the connection: if the player did pay, the purchase stays owned and
        // the game collects it the next time it lists the pending purchases.
        failBuying(StoreError.lost(LABEL));
    }

    private void whenConnected(Callback<?> done, Runnable action) {
        connect(new Callback<Boolean>() {
            @Override
            public void ok(Boolean ready) {
                if (!ready) {
                    done.fail(StoreError.unavailable(LABEL));
                    return;
                }
                try {
                    action.run();
                } catch (RuntimeException e) {
                    Log.e(TAG, "Poolakey refused a call", e);
                    if (buying == done) buying = null;
                    done.fail(StoreError.failed(LABEL));
                }
            }

            @Override
            public void fail(StoreError error) {
                done.fail(error);
            }
        });
    }

    private static StorePurchase purchase(PurchaseInfo info) {
        return new StorePurchase(info.getProductId(), info.getPurchaseToken(), info.getOrderId(), info.getPayload());
    }
}
