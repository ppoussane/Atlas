package ir.charehco.jaddeh.billing;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertSame;
import static org.junit.Assert.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.TimeoutException;
import org.junit.Test;

public class SerialQueueTest {

    /** Holds scheduled timeouts until the test fires them. */
    private static final class FakeScheduler implements SerialQueue.Scheduler {

        final List<Runnable> actions = new ArrayList<>();
        final List<Long> delays = new ArrayList<>();
        int cancelled;

        @Override
        public Runnable schedule(Runnable action, long delayMs) {
            actions.add(action);
            delays.add(delayMs);
            return () -> {
                if (actions.remove(action)) cancelled++;
            };
        }

        void fireAll() {
            for (Runnable action : new ArrayList<>(actions)) {
                actions.remove(action);
                action.run();
            }
        }
    }

    /** A call that waits until the test answers it. */
    private static final class Held implements SerialQueue.Task {

        final String name;
        final List<String> log;
        Runnable done;

        Held(String name, List<String> log) {
            this.name = name;
            this.log = log;
        }

        @Override
        public void run(Runnable done) {
            log.add("start " + name);
            this.done = done;
        }
    }

    private final FakeScheduler scheduler = new FakeScheduler();
    private final SerialQueue queue = new SerialQueue(scheduler);
    private final List<String> log = new ArrayList<>();
    private final List<Exception> failures = new ArrayList<>();
    private final SerialQueue.Failure recordFailure = failures::add;

    @Test
    public void runsCallsOneAtATimeInOrder() {
        Held a = new Held("a", log);
        Held b = new Held("b", log);
        Held c = new Held("c", log);
        queue.add(a, 1000, recordFailure);
        queue.add(b, 1000, recordFailure);
        queue.add(c, 1000, recordFailure);
        assertEquals(List.of("start a"), log);
        assertEquals(3, queue.size());

        a.done.run();
        assertEquals(List.of("start a", "start b"), log);
        b.done.run();
        c.done.run();
        assertEquals(List.of("start a", "start b", "start c"), log);
        assertEquals(0, queue.size());
        assertTrue(failures.isEmpty());
    }

    @Test
    public void callsThatAnswerAtOnceDontNest() {
        // Each call queues the next one and answers at once: 100,000 of them would overflow the stack if each one
        // started the next from inside its answer.
        int[] ran = {0};
        SerialQueue.Task[] step = new SerialQueue.Task[1];
        step[0] = done -> {
            if (++ran[0] < 100_000) queue.add(step[0], 0, recordFailure);
            done.run();
        };
        queue.add(step[0], 0, recordFailure);
        assertEquals(100_000, ran[0]);
        assertEquals(0, queue.size());
    }

    @Test
    public void givesUpOnACallThatDoesntAnswer() {
        Held stuck = new Held("stuck", log);
        Held after = new Held("after", log);
        queue.add(stuck, 30_000, recordFailure);
        queue.add(after, 30_000, recordFailure);
        assertEquals(List.of(30_000L), scheduler.delays);

        scheduler.fireAll(); // the stuck call's timeout
        assertEquals(1, failures.size());
        assertTrue(failures.get(0) instanceof TimeoutException);
        assertEquals(List.of("start stuck", "start after"), log);

        // Its answer comes late: it no longer moves the queue.
        stuck.done.run();
        assertEquals(1, queue.size());
        after.done.run();
        assertEquals(0, queue.size());
        assertEquals(1, failures.size());
    }

    @Test
    public void anAnswerCancelsItsTimeout() {
        Held a = new Held("a", log);
        queue.add(a, 5000, recordFailure);
        assertEquals(1, scheduler.actions.size());
        a.done.run();
        assertEquals(0, scheduler.actions.size());
        assertEquals(1, scheduler.cancelled);
    }

    @Test
    public void noTimeoutForTheTimeoutZero() {
        Held buy = new Held("buy", log);
        queue.add(buy, 0, recordFailure);
        assertTrue(scheduler.actions.isEmpty());
        assertEquals(1, queue.size());
        buy.done.run();
        assertEquals(0, queue.size());
    }

    @Test
    public void aCallThatThrowsIsGivenUp() {
        IllegalStateException boom = new IllegalStateException("boom");
        Held after = new Held("after", log);
        queue.add(done -> {
            throw boom;
        }, 1000, recordFailure);
        queue.add(after, 1000, recordFailure);
        assertEquals(1, failures.size());
        assertSame(boom, failures.get(0));
        assertEquals(List.of("start after"), log);
        assertEquals(1, scheduler.actions.size()); // only the second call's timeout is left
    }

    @Test
    public void answeringTwiceCountsOnce() {
        Held a = new Held("a", log);
        Held b = new Held("b", log);
        Held c = new Held("c", log);
        queue.add(a, 1000, recordFailure);
        queue.add(b, 1000, recordFailure);
        queue.add(c, 1000, recordFailure);
        a.done.run();
        a.done.run(); // must not end b
        assertEquals(List.of("start a", "start b"), log);
        assertEquals(2, queue.size());
    }

    @Test
    public void clearDropsTheCallsNotStarted() {
        Held a = new Held("a", log);
        Held b = new Held("b", log);
        queue.add(a, 1000, recordFailure);
        queue.add(b, 1000, recordFailure);
        queue.clear();
        assertEquals(1, queue.size());
        a.done.run();
        assertEquals(List.of("start a"), log);
        assertEquals(0, queue.size());
    }

    @Test
    public void aFailureMayQueueAnotherCall() {
        Held retry = new Held("retry", log);
        queue.add(new Held("stuck", log), 1000, error -> queue.add(retry, 1000, recordFailure));
        scheduler.fireAll();
        assertEquals(List.of("start stuck", "start retry"), log);
        assertEquals(1, queue.size());
        assertNotNull(retry.done);
    }
}
