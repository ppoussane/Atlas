package ir.charehco.jaddeh.billing;

import androidx.appcompat.app.AppCompatActivity;

/** The myket build's store: Myket. The bazaar build has its own Stores. */
final class Stores {

    private Stores() {}

    static Store create(AppCompatActivity activity) {
        return new MyketStore(activity);
    }
}
