package ir.chareharch.race.billing;

/**
 * Why a store call failed: a code and a message. The game tells "cancelled" apart (the player backed out of the store's
 * payment screen) and shows the message of any other failed purchase, so the messages are written for players.
 */
final class StoreError {

    static final String CANCELLED = "cancelled";
    static final String UNAVAILABLE = "unavailable";
    static final String OWNED_ELSEWHERE = "owned_elsewhere";
    static final String LOST = "lost";
    static final String TIMEOUT = "timeout";
    static final String FAILED = "failed";

    final String code;
    final String message;

    StoreError(String code, String message) {
        this.code = code;
        this.message = message;
    }

    static StoreError cancelled() {
        return new StoreError(CANCELLED, "The purchase was cancelled.");
    }

    /** The store's app isn't there, or can't take payments (not signed in, too old). */
    static StoreError unavailable(String store) {
        return new StoreError(UNAVAILABLE, "Couldn't reach " + store + ". Check that it's installed and you're signed in, then try again.");
    }

    /** The pack is paid for but not consumed, and was bought for another account (another player on this phone). */
    static StoreError ownedElsewhere() {
        return new StoreError(OWNED_ELSEWHERE, "This pack was bought on this phone for another account. Sign in to that account to collect its coins.");
    }

    /** The connection to the store's app broke while its payment screen was open. */
    static StoreError lost(String store) {
        return new StoreError(LOST, "Lost the connection to " + store + ". If you paid, your coins are added the next time you open the coin store.");
    }

    static StoreError timeout(String store) {
        return new StoreError(TIMEOUT, store + " didn't answer. Try again in a moment.");
    }

    static StoreError failed(String store) {
        return new StoreError(FAILED, store + " couldn't finish the purchase. Try again in a moment.");
    }

    @Override
    public String toString() {
        return code + ": " + message;
    }
}
