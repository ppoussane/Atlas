package ir.chareharch.race.billing;

import java.util.ArrayDeque;
import java.util.concurrent.TimeoutException;

/**
 * Runs store calls one at a time, in order. Myket's billing client refuses a call while another one runs, and both
 * stores' libraries have to finish connecting before anything else, so AtlasBillingPlugin queues every call here. A
 * call that never answers (the store's app hung) is given up after its timeout, so the calls behind it still run; its
 * answer, if it comes later, no longer moves the queue. Not thread-safe: use it from one thread (the main thread).
 */
final class SerialQueue {

    /** A call. It runs done once it has answered; running done again does nothing. */
    interface Task {
        void run(Runnable done) throws Exception;
    }

    /** A call the queue gave up on: a TimeoutException when it didn't answer in time, otherwise what it threw. */
    interface Failure {
        void failed(Exception error);
    }

    /** Runs an action after a delay, and returns what cancels it. */
    interface Scheduler {
        Runnable schedule(Runnable action, long delayMs);
    }

    private static final class Entry {
        final Task task;
        final long timeoutMs;
        final Failure onFailure;
        boolean ended;
        Runnable cancelTimeout;

        Entry(Task task, long timeoutMs, Failure onFailure) {
            this.task = task;
            this.timeoutMs = timeoutMs;
            this.onFailure = onFailure;
        }
    }

    private final Scheduler scheduler;
    private final ArrayDeque<Entry> waiting = new ArrayDeque<>();
    private Entry running;
    private boolean starting;

    SerialQueue(Scheduler scheduler) {
        this.scheduler = scheduler;
    }

    /** Queues a call. A timeout of 0 means none. */
    void add(Task task, long timeoutMs, Failure onFailure) {
        waiting.add(new Entry(task, timeoutMs, onFailure));
        next();
    }

    /** Drops the calls that haven't started yet (the activity is going away). */
    void clear() {
        waiting.clear();
    }

    /** Calls waiting or running. */
    int size() {
        return waiting.size() + (running != null ? 1 : 0);
    }

    private void next() {
        // A call that answers at once ends inside start(): the loop starts the one after it, without recursion.
        if (starting) return;
        starting = true;
        try {
            while (running == null && !waiting.isEmpty()) {
                start(waiting.poll());
            }
        } finally {
            starting = false;
        }
    }

    private void start(Entry e) {
        running = e;
        if (e.timeoutMs > 0) {
            e.cancelTimeout = scheduler.schedule(() -> giveUp(e, new TimeoutException("No answer in " + e.timeoutMs + " ms")), e.timeoutMs);
        }
        try {
            e.task.run(() -> {
                if (end(e)) next();
            });
        } catch (Exception error) {
            giveUp(e, error);
        }
    }

    private void giveUp(Entry e, Exception error) {
        if (!end(e)) return;
        try {
            e.onFailure.failed(error);
        } finally {
            next();
        }
    }

    /** Marks a call as answered: false when it already was (a late answer after its timeout). */
    private boolean end(Entry e) {
        if (e.ended) return false;
        e.ended = true;
        if (e.cancelTimeout != null) e.cancelTimeout.run();
        if (running == e) running = null;
        return true;
    }
}
