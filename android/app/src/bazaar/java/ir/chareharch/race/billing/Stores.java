package ir.chareharch.race.billing;

import androidx.appcompat.app.AppCompatActivity;

/** The bazaar build's store: Cafe Bazaar. The myket build has its own Stores. */
final class Stores {

    private Stores() {}

    static Store create(AppCompatActivity activity) {
        return new BazaarStore(activity);
    }
}
