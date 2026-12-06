package ir.chareharch.race.billing;

import android.app.Activity;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import ir.chareharch.race.BuildConfig;
import ir.myket.billingclient.IabHelper;
import ir.myket.billingclient.util.IabResult;
import ir.myket.billingclient.util.Purchase;
import ir.myket.billingclient.util.SkuDetails;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Myket, through its billing client (ir.myket:billing, see github.com/myketstore/billing-sample-android). Without the
 * Myket app it takes payments on Myket's website. The client checks each purchase's signature with the app's RSA key
 * (BuildConfig.MYKET_RSA_KEY, from the Gradle property myketRsaKey), and the server checks the purchase again with
 * Myket's API before adding coins. The client refuses a call while another one runs, which AtlasBillingPlugin's queue
 * sees to; some of its answers come from other threads, so each one moves to the main thread first.
 */
final class MyketStore implements Store {

    private static final String TAG = AtlasBillingPlugin.TAG;
    private static final String LABEL = "Myket";
    /** purchaseState of a paid purchase. */
    private static final int PURCHASED = 0;

    private final Activity activity;
    private final Handler main = new Handler(Looper.getMainLooper());
    private IabHelper helper;
    private boolean ready;
    /** Myket's purchases by token: the client consumes a whole purchase, while the game only keeps its token. */
    private final Map<String, Purchase> known = new HashMap<>();

    MyketStore(Activity activity) {
        this.activity = activity;
    }

    @Override
    public String name() {
        return "myket";
    }

    @Override
    public String label() {
        return LABEL;
    }

    @Override
    public void connect(Callback<Boolean> done) {
        if (helper != null && ready) {
            done.ok(true);
            return;
        }
        close();
        if (BuildConfig.MYKET_RSA_KEY.isEmpty()) {
            Log.e(TAG, "This build has no myketRsaKey: Myket's client will turn down every purchase's signature");
        }
        IabHelper setup;
        try {
            setup = new IabHelper(activity, BuildConfig.MYKET_RSA_KEY);
            setup.enableDebugLogging(BuildConfig.DEBUG, "Myket");
            helper = setup;
            setup.startSetup(result -> onMain(() -> {
                if (helper != setup) return; // closed meanwhile
                if (result.isSuccess()) {
                    ready = true;
                    done.ok(true);
                } else {
                    Log.w(TAG, "Myket can't take payments here: " + result);
                    close();
                    done.ok(false);
                }
            }));
        } catch (RuntimeException | LinkageError e) { // LinkageError: a library the client needs is missing
            Log.e(TAG, "Couldn't start Myket's billing client", e);
            close();
            done.ok(false);
        }
    }

    @Override
    public void prices(List<String> productIds, Callback<Map<String, String>> done) {
        whenReady(done, () -> helper.queryInventoryAsync(true, productIds, (result, inventory) -> onMain(() -> {
            if (result.isFailure() || inventory == null) {
                Log.w(TAG, "Myket sent no prices: " + result);
                done.fail(StoreError.failed(LABEL));
                return;
            }
            remember(inventory.getAllPurchases());
            Map<String, String> prices = new HashMap<>();
            for (String productId : productIds) {
                SkuDetails sku = inventory.getSkuDetails(productId);
                if (sku != null && sku.getPrice() != null && !sku.getPrice().isEmpty()) prices.put(productId, sku.getPrice());
            }
            done.ok(prices);
        })));
    }

    @Override
    public void buy(String productId, String payload, Callback<StorePurchase> done) {
        whenReady(done, () -> helper.launchPurchaseFlow(activity, productId, (result, purchase) -> onMain(() -> {
            int response = result.getResponse();
            if (purchase != null && (result.isSuccess() || response == IabHelper.IABHELPER_VERIFICATION_FAILED)) {
                // A signature that doesn't match means this build's key is wrong, not that the purchase is: the server
                // asks Myket about every purchase anyway, so a paid one goes on to it.
                if (!result.isSuccess()) Log.e(TAG, "A Myket purchase's signature doesn't match myketRsaKey: check the key");
                remember(purchase);
                done.ok(purchase(purchase));
            } else if (response == IabHelper.IABHELPER_USER_CANCELLED || response == IabHelper.BILLING_RESPONSE_RESULT_USER_CANCELED) {
                done.fail(StoreError.cancelled());
            } else {
                Log.w(TAG, "Myket purchase of " + productId + " failed: " + result);
                afterFailure(productId, payload, done);
            }
        }), payload));
    }

    @Override
    public void consume(String purchaseToken, Callback<Void> done) {
        whenReady(done, () -> {
            Purchase purchase = known.get(purchaseToken);
            if (purchase != null) {
                consumeNow(purchase, done);
                return;
            }
            // Not seen since the app started: look for it among the purchases owned.
            owned(new Callback<List<StorePurchase>>() {
                @Override
                public void ok(List<StorePurchase> owned) {
                    Purchase found = known.get(purchaseToken);
                    if (found != null) consumeNow(found, done);
                    else done.ok(null); // not owned any more: consumed already
                }

                @Override
                public void fail(StoreError error) {
                    done.fail(error);
                }
            });
        });
    }

    @Override
    public void purchases(Callback<List<StorePurchase>> done) {
        whenReady(done, () -> owned(done));
    }

    @Override
    public void close() {
        IabHelper old = helper;
        helper = null;
        ready = false;
        if (old != null) {
            try {
                old.dispose();
            } catch (RuntimeException e) {
                Log.w(TAG, "Couldn't close Myket's billing client", e);
            }
        }
    }

    /** Paid purchases not consumed yet. Needs the client set up. */
    private void owned(Callback<List<StorePurchase>> done) {
        helper.queryInventoryAsync(false, (result, inventory) -> onMain(() -> {
            if (result.isFailure() || inventory == null) {
                Log.w(TAG, "Myket didn't list the purchases: " + result);
                done.fail(StoreError.failed(LABEL));
                return;
            }
            List<Purchase> all = inventory.getAllPurchases();
            remember(all);
            List<StorePurchase> paid = new ArrayList<>();
            for (Purchase purchase : all) {
                if (IabHelper.ITEM_TYPE_INAPP.equals(purchase.getItemType()) && purchase.getPurchaseState() == PURCHASED) paid.add(purchase(purchase));
            }
            done.ok(paid);
        }));
    }

    /** After a failed purchase: an earlier purchase of the pack may be what's in the way (FailedBuy). */
    private void afterFailure(String productId, String payload, Callback<StorePurchase> done) {
        try {
            owned(new Callback<List<StorePurchase>>() {
                @Override
                public void ok(List<StorePurchase> owned) {
                    FailedBuy.answer(owned, productId, payload, StoreError.failed(LABEL), done);
                }

                @Override
                public void fail(StoreError ignored) {
                    done.fail(StoreError.failed(LABEL));
                }
            });
        } catch (RuntimeException e) {
            Log.w(TAG, "Couldn't list Myket purchases", e);
            done.fail(StoreError.failed(LABEL));
        }
    }

    private void consumeNow(Purchase purchase, Callback<Void> done) {
        helper.consumeAsync(purchase, (consumed, result) -> onMain(() -> {
            // "Item not owned": consumed already.
            if (result.isSuccess() || result.getResponse() == IabHelper.BILLING_RESPONSE_RESULT_ITEM_NOT_OWNED) {
                known.remove(purchase.getToken());
                done.ok(null);
            } else {
                Log.w(TAG, "Myket didn't consume a purchase: " + result);
                done.fail(StoreError.failed(LABEL));
            }
        }));
    }

    private void remember(List<Purchase> purchases) {
        for (Purchase purchase : purchases) remember(purchase);
    }

    private void remember(Purchase purchase) {
        if (purchase.getToken() != null && !purchase.getToken().isEmpty()) known.put(purchase.getToken(), purchase);
    }

    private void whenReady(Callback<?> done, Runnable action) {
        connect(new Callback<Boolean>() {
            @Override
            public void ok(Boolean isReady) {
                if (!isReady) {
                    done.fail(StoreError.unavailable(LABEL));
                    return;
                }
                try {
                    action.run();
                } catch (RuntimeException e) {
                    Log.e(TAG, "Myket's billing client refused a call", e);
                    done.fail(StoreError.failed(LABEL));
                }
            }

            @Override
            public void fail(StoreError error) {
                done.fail(error);
            }
        });
    }

    private void onMain(Runnable action) {
        if (Looper.myLooper() == Looper.getMainLooper()) action.run();
        else main.post(action);
    }

    private static StorePurchase purchase(Purchase purchase) {
        return new StorePurchase(purchase.getSku(), purchase.getToken(), purchase.getOrderId(), purchase.getDeveloperPayload());
    }
}
