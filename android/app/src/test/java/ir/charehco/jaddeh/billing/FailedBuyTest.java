package ir.charehco.jaddeh.billing;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertSame;

import java.util.List;
import org.junit.Test;

public class FailedBuyTest {

    private static final String PAYLOAD = "atlas:7";
    private static final StoreError FAILURE = StoreError.failed("Cafe Bazaar");

    /** Keeps whichever answer comes. */
    private static final class Answer implements Callback<StorePurchase> {

        StorePurchase purchase;
        StoreError error;
        int calls;

        @Override
        public void ok(StorePurchase value) {
            purchase = value;
            calls++;
        }

        @Override
        public void fail(StoreError value) {
            error = value;
            calls++;
        }
    }

    private static StorePurchase owned(String productId, String token, String payload) {
        return new StorePurchase(productId, token, "order-" + token, payload);
    }

    private static Answer answer(List<StorePurchase> owned, String productId) {
        Answer answer = new Answer();
        FailedBuy.answer(owned, productId, PAYLOAD, FAILURE, answer);
        assertEquals(1, answer.calls);
        return answer;
    }

    @Test
    public void handsBackThePlayersEarlierPurchaseOfThePack() {
        StorePurchase earlier = owned("coins_8000", "t1", PAYLOAD);
        Answer answer = answer(List.of(owned("coins_3000", "t0", PAYLOAD), earlier), "coins_8000");
        assertSame(earlier, answer.purchase);
        assertNull(answer.error);
    }

    @Test
    public void thePacksPurchaseForAnotherAccountIsOwnedElsewhere() {
        Answer answer = answer(List.of(owned("coins_8000", "t1", "atlas:8")), "coins_8000");
        assertNull(answer.purchase);
        assertEquals(StoreError.OWNED_ELSEWHERE, answer.error.code);
    }

    @Test
    public void aPurchaseWithoutPayloadIsNotThePlayers() {
        Answer answer = answer(List.of(owned("coins_8000", "t1", null)), "coins_8000");
        assertEquals(StoreError.OWNED_ELSEWHERE, answer.error.code);
    }

    @Test
    public void thePlayersPurchaseWinsOverAnotherAccountsOne() {
        StorePurchase mine = owned("coins_8000", "t2", PAYLOAD);
        Answer answer = answer(List.of(owned("coins_8000", "t1", "atlas:8"), mine), "coins_8000");
        assertSame(mine, answer.purchase);
    }

    @Test
    public void withoutAnEarlierPurchaseTheFailureStands() {
        Answer answer = answer(List.of(owned("coins_3000", "t0", PAYLOAD)), "coins_8000");
        assertSame(FAILURE, answer.error);
        assertSame(FAILURE, answer(List.of(), "coins_8000").error);
    }
}
