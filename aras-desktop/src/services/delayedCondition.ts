export type DelayedTogglePhase = 'off' | 'pending' | 'active';

export interface DelayedToggleSnapshot {
  phase: DelayedTogglePhase;
  remainingSeconds: number;
}

export interface DelayedToggleClock {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => ReturnType<typeof setTimeout>;
  clearTimeout: (id: ReturnType<typeof setTimeout>) => void;
  setInterval: (fn: () => void, ms: number) => ReturnType<typeof setInterval>;
  clearInterval: (id: ReturnType<typeof setInterval>) => void;
}

export interface DelayedToggleOptions {
  delayMs?: number;
  onChange?: (snapshot: DelayedToggleSnapshot) => void;
  onActivate?: () => void;
  clock?: DelayedToggleClock;
}

export const DEFAULT_TEST_TRIGGER_DELAY_MS = 5000;

const defaultClock: DelayedToggleClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => globalThis.setTimeout(fn, ms),
  clearTimeout: id => globalThis.clearTimeout(id),
  setInterval: (fn, ms) => globalThis.setInterval(fn, ms),
  clearInterval: id => globalThis.clearInterval(id),
};

/**
 * Wall-clock delayed toggle for simulated condition tests.
 * Uses real timers instead of requestAnimationFrame so scheduled triggers still
 * fire if the main window is hidden to the system tray before the delay elapses.
 */
export function createDelayedToggle(options: DelayedToggleOptions = {}) {
  const delayMs = Math.max(0, options.delayMs ?? DEFAULT_TEST_TRIGGER_DELAY_MS);
  const clock = options.clock ?? defaultClock;

  let phase: DelayedTogglePhase = 'off';
  let remainingSeconds = 0;
  let deadline = 0;
  let triggerTimer: ReturnType<typeof setTimeout> | null = null;
  let tickTimer: ReturnType<typeof setInterval> | null = null;

  function emit() {
    options.onChange?.({ phase, remainingSeconds });
  }

  function clearTimers() {
    if (triggerTimer !== null) {
      clock.clearTimeout(triggerTimer);
      triggerTimer = null;
    }
    if (tickTimer !== null) {
      clock.clearInterval(tickTimer);
      tickTimer = null;
    }
  }

  function updateCountdown() {
    if (phase !== 'pending') return;
    const nextSeconds = Math.max(1, Math.ceil((deadline - clock.now()) / 1000));
    if (nextSeconds !== remainingSeconds) {
      remainingSeconds = nextSeconds;
      emit();
    }
  }

  function activate() {
    clearTimers();
    phase = 'active';
    remainingSeconds = 0;
    emit();
    options.onActivate?.();
  }

  function start() {
    clearTimers();
    if (delayMs === 0) {
      activate();
      return;
    }
    phase = 'pending';
    deadline = clock.now() + delayMs;
    remainingSeconds = Math.max(1, Math.ceil(delayMs / 1000));
    emit();
    triggerTimer = clock.setTimeout(activate, delayMs);
    tickTimer = clock.setInterval(updateCountdown, 200);
  }

  function cancelOrTurnOff() {
    clearTimers();
    if (phase === 'off' && remainingSeconds === 0) return;
    phase = 'off';
    remainingSeconds = 0;
    emit();
  }

  function toggle() {
    if (phase === 'off') {
      start();
    } else {
      cancelOrTurnOff();
    }
  }

  function getSnapshot(): DelayedToggleSnapshot {
    return { phase, remainingSeconds };
  }

  function dispose() {
    clearTimers();
  }

  return {
    toggle,
    start,
    cancelOrTurnOff,
    getSnapshot,
    dispose,
  };
}
