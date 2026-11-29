// The GAME ROOM timer: players set the minutes within the scenario's bounds, then start, pause and reset it.
// Time is kept as an end timestamp while running, so a phone that sleeps or a throttled tab still ends on time.

export type TimerBounds = { min: number; max: number };

/** Longest timer a scenario may set (3 hours): a typo in the admin should not make a day-long timer. */
export const TIMER_CAP_MINUTES = 180;

const whole = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : null);

/**
 * The bounds of a scenario's timer, or null when it has none (both empty). One bound alone fixes the timer to it;
 * swapped bounds are put in order; everything is kept within 1..TIMER_CAP_MINUTES.
 */
export function timerBounds(minMinutes: number | null | undefined, maxMinutes: number | null | undefined): TimerBounds | null {
  let min = whole(minMinutes);
  let max = whole(maxMinutes);
  if (min === null && max === null) return null;
  min ??= max!;
  max ??= min;
  if (min > max) [min, max] = [max, min];
  const fit = (v: number) => Math.min(TIMER_CAP_MINUTES, Math.max(1, v));
  return { min: fit(min), max: fit(max) };
}

/** A minute value the players typed or slid, kept inside the bounds. Not a number: the lower bound. */
export function clampMinutes(value: number, bounds: TimerBounds): number {
  if (!Number.isFinite(value)) return bounds.min;
  return Math.min(bounds.max, Math.max(bounds.min, Math.round(value)));
}

export type TimerState =
  | { status: "idle"; totalMs: number }
  | { status: "running"; totalMs: number; endsAt: number }
  | { status: "paused"; totalMs: number; leftMs: number }
  | { status: "done"; totalMs: number };

export const idleTimer = (minutes: number): TimerState => ({ status: "idle", totalMs: Math.max(0, minutes) * 60_000 });

/** Starts from idle, or resumes from a pause. Running or done timers stay as they are. */
export function startTimer(state: TimerState, now: number): TimerState {
  if (state.status === "idle") return state.totalMs > 0 ? { status: "running", totalMs: state.totalMs, endsAt: now + state.totalMs } : { status: "done", totalMs: 0 };
  if (state.status === "paused") return { status: "running", totalMs: state.totalMs, endsAt: now + state.leftMs };
  return state;
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  if (state.status !== "running") return state;
  const leftMs = state.endsAt - now;
  return leftMs > 0 ? { status: "paused", totalMs: state.totalMs, leftMs } : { status: "done", totalMs: state.totalMs };
}

/** A running timer whose time is up becomes done; anything else is unchanged. */
export function tickTimer(state: TimerState, now: number): TimerState {
  return state.status === "running" && now >= state.endsAt ? { status: "done", totalMs: state.totalMs } : state;
}

export function leftMs(state: TimerState, now: number): number {
  switch (state.status) {
    case "idle":
      return state.totalMs;
    case "running":
      return Math.max(0, state.endsAt - now);
    case "paused":
      return state.leftMs;
    case "done":
      return 0;
  }
}

/** 0 at the start, 1 when the time is up. */
export function timerProgress(state: TimerState, now: number): number {
  if (state.totalMs <= 0) return 1;
  return Math.min(1, Math.max(0, 1 - leftMs(state, now) / state.totalMs));
}

/** 754_000 → "12:34"; seconds round up so the clock shows 0:00 only when the time is really up. Hours as "1:05:00". */
export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, "0");
  return h > 0 ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}
