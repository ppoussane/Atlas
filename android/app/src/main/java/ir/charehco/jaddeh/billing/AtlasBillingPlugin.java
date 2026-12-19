package ir.charehco.jaddeh.billing;

import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.TimeoutException;
import java.util.function.Consumer;

/**
 * AtlasBilling: how the game sells coin packs in the Android app (window.Capacitor.Plugins.AtlasBilling, see
 * games/race/src/net/coins.ts). Each build flavor brings its own store (Stores.create): Cafe Bazaar in the bazaar build,
 * Myket in the myket build. The game sends every purchase to the server, which checks it with the store and adds the
 * coins, and only then consumes it here. Calls reach the store one at a time (SerialQueue), on the main thread.
 */
@CapacitorPlugin(name = "AtlasBilling")
public class AtlasBillingPlugin extends Plugin {

    static final String TAG = "AtlasBilling";

    /** How long a store call may take before it's given up. */
    private static final long TIMEOUT_MS = 30_000;
    /**
     * The payment screen waits for the player, and a bank's page can take minutes. It still has a limit: a store that
     * never answered would hold up every call after it until the game restarts.
     */
    private static final long BUY_TIMEOUT_MS = 15 * 60_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final SerialQueue queue = new SerialQueue((action, delayMs) -> {
        main.postDelayed(action, delayMs);
        return () -> main.removeCallbacks(action);
    });
    private Store store;

    /** { store, ready }: this build's store, and whether its app is there to pay with. Never rejects. */
    @PluginMethod
    public void info(PluginCall call) {
        enqueue(TIMEOUT_MS, done -> store().connect(answer(done, ready -> call.resolve(info(ready)), error -> call.resolve(info(false)))), error -> call.resolve(info(false)));
    }

    /** { prices }: the store's own price text ("۲۵٬۰۰۰ تومان") for each product id it knows. */
    @PluginMethod
    public void prices(PluginCall call) {
        List<String> productIds = strings(call.getArray("productIds"));
        if (productIds == null) {
            call.reject("prices needs productIds, a list of product ids.", "invalid");
            return;
        }
        enqueue(TIMEOUT_MS, done -> store().prices(productIds, answer(done, prices -> {
            JSObject byId = new JSObject();
            for (Map.Entry<String, String> price : prices.entrySet()) byId.put(price.getKey(), price.getValue());
            JSObject out = new JSObject();
            out.put("prices", byId);
            call.resolve(out);
        }, error -> reject(call, error))), error -> reject(call, error));
    }

    /**
     * Opens the store's payment screen: { productId, purchaseToken, orderId? } once paid. Rejects with the code
     * "cancelled" when the player backs out.
     */
    @PluginMethod
    public void buy(PluginCall call) {
        String productId = call.getString("productId");
        String payload = call.getString("payload");
        if (productId == null || productId.isEmpty() || payload == null || payload.isEmpty()) {
            call.reject("buy needs a productId and a payload.", "invalid");
            return;
        }
        // Given up on: if the player did pay, the purchase stays owned and the game collects it (pending).
        enqueue(BUY_TIMEOUT_MS, done -> store().buy(productId, payload, answer(done, purchase -> call.resolve(purchase.toJson()), error -> reject(call, error))), error -> reject(call, StoreError.lost(store().label())));
    }

    /** Consumes a purchase the server has counted, so the pack can be bought again. */
    @PluginMethod
    public void consume(PluginCall call) {
        String purchaseToken = call.getString("purchaseToken");
        if (purchaseToken == null || purchaseToken.isEmpty()) {
            call.reject("consume needs a purchaseToken.", "invalid");
            return;
        }
        enqueue(TIMEOUT_MS, done -> store().consume(purchaseToken, answer(done, nothing -> call.resolve(), error -> reject(call, error))), error -> reject(call, error));
    }

    /** { purchases }: paid purchases not consumed yet, whose coins may not have reached the server. */
    @PluginMethod
    public void pending(PluginCall call) {
        enqueue(TIMEOUT_MS, done -> store().purchases(answer(done, purchases -> {
            JSArray list = new JSArray();
            for (StorePurchase purchase : purchases) list.put(purchase.toJson());
            JSObject out = new JSObject();
            out.put("purchases", list);
            call.resolve(out);
        }, error -> reject(call, error))), error -> reject(call, error));
    }

    @Override
    protected void handleOnDestroy() {
        queue.clear();
        if (store != null) {
            store.close();
            store = null;
        }
        super.handleOnDestroy();
    }

    /** This build's store, made on first use (on the main thread). */
    private Store store() {
        if (store == null) store = Stores.create(getActivity());
        return store;
    }

    private JSObject info(boolean ready) {
        JSObject out = new JSObject();
        out.put("store", store().name());
        out.put("ready", ready);
        return out;
    }

    /** Queues a store call on the main thread. onGiveUp answers the call when it times out or throws. */
    private void enqueue(long timeoutMs, SerialQueue.Task task, Consumer<StoreError> onGiveUp) {
        main.post(() -> queue.add(task, timeoutMs, error -> {
            boolean timedOut = error instanceof TimeoutException;
            if (timedOut) Log.w(TAG, "The store didn't answer in time");
            else Log.e(TAG, "A store call failed", error);
            onGiveUp.accept(timedOut ? StoreError.timeout(store().label()) : StoreError.failed(store().label()));
        }));
    }

    /** A store callback that frees the queue, then answers the game, on the main thread. */
    private <T> Callback<T> answer(Runnable done, Consumer<T> ok, Consumer<StoreError> fail) {
        return new Callback<T>() {
            @Override
            public void ok(T value) {
                onMain(() -> {
                    done.run();
                    ok.accept(value);
                });
            }

            @Override
            public void fail(StoreError error) {
                onMain(() -> {
                    done.run();
                    fail.accept(error);
                });
            }
        };
    }

    private void onMain(Runnable action) {
        if (Looper.myLooper() == Looper.getMainLooper()) action.run();
        else main.post(action);
    }

    private static void reject(PluginCall call, StoreError error) {
        if (!StoreError.CANCELLED.equals(error.code)) Log.w(TAG, "Store call failed: " + error);
        call.reject(error.message, error.code);
    }

    /** A list of non-empty strings, or null when it's missing or holds anything else. */
    private static List<String> strings(JSArray array) {
        if (array == null) return null;
        List<String> out = new ArrayList<>();
        for (int i = 0; i < array.length(); i++) {
            Object value = array.opt(i);
            if (!(value instanceof String) || ((String) value).isEmpty()) return null;
            out.add((String) value);
        }
        return out;
    }
}
