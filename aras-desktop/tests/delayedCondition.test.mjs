import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createDelayedToggle,
  DEFAULT_TEST_TRIGGER_DELAY_MS,
} from '../src/services/delayedCondition.ts';

function createFakeClock() {
  let nowMs = 1000;
  let nextId = 1;
  const timeouts = new Map();
  const intervals = new Map();

  const clock = {
    now: () => nowMs,
    setTimeout: (fn, ms) => {
      const id = nextId++;
      timeouts.set(id, { fn, at: nowMs + ms });
      return id;
    },
    clearTimeout: id => {
      timeouts.delete(id);
    },
    setInterval: (fn, ms) => {
      const id = nextId++;
      intervals.set(id, { fn, every: ms, next: nowMs + ms });
      return id;
    },
    clearInterval: id => {
      intervals.delete(id);
    },
  };

  function advanceBy(ms) {
    const target = nowMs + ms;
    while (nowMs < target) {
      let nextEvent = target;
      for (const t of timeouts.values()) nextEvent = Math.min(nextEvent, t.at);
      for (const iv of intervals.values()) nextEvent = Math.min(nextEvent, iv.next);
      nowMs = nextEvent;

      for (const [id, iv] of [...intervals.entries()]) {
        if (iv.next <= nowMs) {
          iv.next += iv.every;
          iv.fn();
        }
      }
      for (const [id, t] of [...timeouts.entries()]) {
        if (t.at <= nowMs) {
          timeouts.delete(id);
          t.fn();
        }
      }
    }
  }

  return { clock, advanceBy, pendingCount: () => timeouts.size + intervals.size };
}

test('delayed toggle counts down over the configured delay and activates cleanly', () => {
  assert.equal(DEFAULT_TEST_TRIGGER_DELAY_MS, 5000);
  const { clock, advanceBy, pendingCount } = createFakeClock();
  const seen = [];
  let activations = 0;

  const toggle = createDelayedToggle({
    delayMs: 5000,
    clock,
    onChange: snapshot => seen.push({ ...snapshot }),
    onActivate: () => {
      activations++;
    },
  });

  assert.deepEqual(toggle.getSnapshot(), { phase: 'off', remainingSeconds: 0 });
  toggle.toggle();
  assert.deepEqual(toggle.getSnapshot(), { phase: 'pending', remainingSeconds: 5 });
  assert.equal(activations, 0);

  advanceBy(2100);
  assert.deepEqual(toggle.getSnapshot(), { phase: 'pending', remainingSeconds: 3 });
  assert.equal(activations, 0);

  advanceBy(2900);
  assert.deepEqual(toggle.getSnapshot(), { phase: 'active', remainingSeconds: 0 });
  assert.equal(activations, 1);
  assert.equal(pendingCount(), 0, 'timers cleared once activated');

  // Turning off an active condition takes effect immediately.
  toggle.toggle();
  assert.deepEqual(toggle.getSnapshot(), { phase: 'off', remainingSeconds: 0 });
  assert.ok(seen.some(s => s.phase === 'pending' && s.remainingSeconds === 4));
});

test('toggling again while pending cancels before activation and clears timers', () => {
  const { clock, advanceBy, pendingCount } = createFakeClock();
  let activations = 0;

  const toggle = createDelayedToggle({
    delayMs: 5000,
    clock,
    onActivate: () => {
      activations++;
    },
  });

  toggle.toggle();
  advanceBy(1500);
  assert.equal(toggle.getSnapshot().phase, 'pending');

  // Cancel before delay finishes.
  toggle.toggle();
  assert.deepEqual(toggle.getSnapshot(), { phase: 'off', remainingSeconds: 0 });
  assert.equal(pendingCount(), 0);

  advanceBy(6000);
  assert.equal(activations, 0, 'cancelled trigger must not activate');
  assert.equal(toggle.getSnapshot().phase, 'off');
});

test('dispose cancels active countdown timers cleanly', () => {
  const { clock, advanceBy, pendingCount } = createFakeClock();
  let activations = 0;

  const toggle = createDelayedToggle({
    delayMs: 5000,
    clock,
    onActivate: () => {
      activations++;
    },
  });

  toggle.toggle();
  assert.ok(pendingCount() > 0);
  toggle.dispose();
  assert.equal(pendingCount(), 0);

  advanceBy(6000);
  assert.equal(activations, 0);
});
