package ir.charehco.jaddeh.billing;

/** The answer to one store call: either ok or fail is called, once. */
interface Callback<T> {
    void ok(T value);

    void fail(StoreError error);
}
