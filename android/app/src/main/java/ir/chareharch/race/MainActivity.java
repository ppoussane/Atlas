package ir.chareharch.race;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import ir.chareharch.race.billing.AtlasBillingPlugin;

/** Road Atlas: the game's web build (dist-app, copied in by `npx cap sync android`) in a full-screen WebView. */
public class MainActivity extends BridgeActivity {

    /**
     * Android's back button and back gesture act as the game's Escape key, which pauses a race and closes a menu. The
     * title screen has nothing to go back to, so there back leaves the game, as in other apps; the script tells which
     * screen is showing by the title screen's class (overlay-title in src/ui/Screens.tsx).
     */
    private static final String BACK =
        "(function () {" +
        "  var atTitle = !!document.querySelector('.overlay-title');" +
        "  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true }));" +
        "  return atTitle;" +
        "})()";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The coin store's link to Cafe Bazaar or Myket (window.Capacitor.Plugins.AtlasBilling, see src/net/coins.ts).
        registerPlugin(AtlasBillingPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        hideSystemBars();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (getBridge() == null || getBridge().getWebView() == null) {
                    moveTaskToBack(true);
                    return;
                }
                getBridge().getWebView().evaluateJavascript(BACK, atTitle -> {
                    if ("true".equals(atTitle)) moveTaskToBack(true);
                });
            }
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // The bars come back while another screen (a store's payment screen, say) is in front.
        if (hasFocus) hideSystemBars();
    }

    /**
     * The game fills the screen, pedals at its edges: a swipe from an edge shows the status and navigation bars for a
     * moment, over the game, and they hide again by themselves.
     */
    private void hideSystemBars() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        bars.hide(WindowInsetsCompat.Type.systemBars());
    }
}
