import { describe, expect, test } from "vitest";
import {
  clampMinutes,
  formatClock,
  idleTimer,
  leftMs,
  pauseTimer,
  startTimer,
  tickTimer,
  TIMER_CAP_MINUTES,
  timerBounds,
  timerProgress,
} from "@/domain/play/timer";

describe("timer bounds", () => {
  test("no bounds: no timer", () => {
    expect(timerBounds(null, null)).toBeNull();
    expect(timerBounds(undefined, undefined)).toBeNull();
  });

  test("both bounds as given", () => {
    expect(timerBounds(10, 30)).toEqual({ min: 10, max: 30 });
  });

  test("one bound fixes the timer, swapped bounds are put in order", () => {
    expect(timerBounds(15, null)).toEqual({ min: 15, max: 15 });
    expect(timerBounds(null, 20)).toEqual({ min: 20, max: 20 });
    expect(timerBounds(30, 10)).toEqual({ min: 10, max: 30 });
  });

  test("bounds stay within 1 minute and the cap", () => {
    expect(timerBounds(0, 5000)).toEqual({ min: 1, max: TIMER_CAP_MINUTES });
    expect(timerBounds(-5, -1)).toEqual({ min: 1, max: 1 });
  });
});

describe("clamping the minutes", () => {
  const b = { min: 10, max: 30 };
  test("inside, below and above the bounds", () => {
    expect(clampMinutes(20, b)).toBe(20);
    expect(clampMinutes(5, b)).toBe(10);
    expect(clampMinutes(45, b)).toBe(30);
  });
  test("fractions round, nonsense falls back to the lower bound", () => {
    expect(clampMinutes(12.6, b)).toBe(13);
    expect(clampMinutes(Number.NaN, b)).toBe(10);
    expect(clampMinutes(Number.POSITIVE_INFINITY, b)).toBe(10);
  });
});

describe("timer state", () => {
  const t0 = 1_000_000;

  test("start, pause, resume, finish", () => {
    let s = idleTimer(10);
    expect(leftMs(s, t0)).toBe(600_000);
    s = startTimer(s, t0);
    expect(s.status).toBe("running");
    expect(leftMs(s, t0 + 60_000)).toBe(540_000);
    s = pauseTimer(s, t0 + 60_000);
    expect(s).toEqual({ status: "paused", totalMs: 600_000, leftMs: 540_000 });
    // Time passing while paused does not count.
    expect(leftMs(s, t0 + 999_999)).toBe(540_000);
    s = startTimer(s, t0 + 100_000);
    expect(tickTimer(s, t0 + 100_000 + 539_999).status).toBe("running");
    s = tickTimer(s, t0 + 100_000 + 540_000);
    expect(s.status).toBe("done");
    expect(leftMs(s, t0)).toBe(0);
    expect(timerProgress(s, t0)).toBe(1);
  });

  test("progress goes from 0 to 1", () => {
    const s = startTimer(idleTimer(1), t0);
    expect(timerProgress(s, t0)).toBe(0);
    expect(timerProgress(s, t0 + 30_000)).toBeCloseTo(0.5);
    expect(timerProgress(s, t0 + 90_000)).toBe(1);
  });

  test("pausing after the end finishes the timer", () => {
    const s = startTimer(idleTimer(1), t0);
    expect(pauseTimer(s, t0 + 61_000).status).toBe("done");
  });

  test("starting a running or finished timer changes nothing", () => {
    const running = startTimer(idleTimer(1), t0);
    expect(startTimer(running, t0 + 5_000)).toBe(running);
    const done = { status: "done", totalMs: 60_000 } as const;
    expect(startTimer(done, t0)).toBe(done);
  });
});

describe("clock", () => {
  test("minutes and seconds, rounding seconds up", () => {
    expect(formatClock(754_000)).toBe("12:34");
    expect(formatClock(1)).toBe("0:01");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-5)).toBe("0:00");
    expect(formatClock(59_001)).toBe("1:00");
  });
  test("hours", () => {
    expect(formatClock(3_900_000)).toBe("1:05:00");
  });
});
