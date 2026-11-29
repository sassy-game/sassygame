"use client";

import { useEffect, useState } from "react";
import {
  clampMinutes,
  formatClock,
  idleTimer,
  leftMs,
  pauseTimer,
  startTimer,
  tickTimer,
  timerProgress,
  type TimerBounds,
  type TimerState,
} from "@/domain/play/timer";
import styles from "./scenario.module.css";
import { fill, type GameTexts } from "./texts";

const RING = 2 * Math.PI * 52;

/**
 * The scenario timer: minutes within the scenario's bounds, start, pause, reset. While it runs the screen stays awake
 * (Wake Lock, where the browser has it); at the end the phone vibrates softly (where it can) and the panel lights up.
 */
export function ScenarioTimer({ bounds, t }: { bounds: TimerBounds; t: GameTexts["timer"] }) {
  const [minutes, setMinutes] = useState(bounds.min);
  const [state, setState] = useState<TimerState>(() => idleTimer(bounds.min));
  const [now, setNow] = useState(0);
  const running = state.status === "running";

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      const at = Date.now();
      setNow(at);
      setState((s) => tickTimer(s, at));
    }, 250);
    return () => window.clearInterval(id);
  }, [running]);

  useEffect(() => {
    if (state.status !== "done") return;
    try {
      navigator.vibrate?.([180, 90, 180]);
    } catch {
      // Not allowed here: the visual state is enough.
    }
  }, [state.status]);

  // Keep the screen awake while the timer runs; the lock is dropped when the page is hidden, so take it again on return.
  useEffect(() => {
    if (!running || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      try {
        const l = await navigator.wakeLock.request("screen");
        if (stopped) await l.release();
        else lock = l;
      } catch {
        // Refused (battery saver, no permission): the timer still works.
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && (!lock || lock.released)) void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      document.removeEventListener("visibilitychange", onVisible);
      lock?.release().catch(() => {});
    };
  }, [running]);

  const setTo = (value: number) => {
    const m = clampMinutes(value, bounds);
    setMinutes(m);
    setState(idleTimer(m));
  };
  const act = (next: (s: TimerState, at: number) => TimerState) => {
    const at = Date.now();
    setNow(at);
    setState((s) => next(s, at));
  };

  const left = leftMs(state, now);
  const progress = timerProgress(state, now);
  const fixed = bounds.min === bounds.max;
  const status = state.status === "done" ? t.up : state.status === "running" ? t.running : state.status === "paused" ? t.paused : "";

  return (
    <section className={styles.timer} data-state={state.status} aria-labelledby="timer-title">
      <h2 id="timer-title" className={styles.timerTitle}>
        {t.title}
      </h2>

      <div className={styles.clock}>
        <svg viewBox="0 0 120 120" className={styles.ring} aria-hidden="true">
          <circle cx="60" cy="60" r="52" className={styles.ringTrack} />
          <circle cx="60" cy="60" r="52" className={styles.ringFill} strokeDasharray={RING} strokeDashoffset={RING * progress} />
        </svg>
        <span className={styles.clockText} role="timer" aria-label={formatClock(left)}>
          {formatClock(left)}
        </span>
      </div>
      <p className={styles.timerStatus} role="status">
        {status}
      </p>

      {state.status === "idle" && !fixed && (
        <div className={styles.minutes}>
          <button type="button" className={`sg-btn sg-btn--quiet ${styles.step}`} onClick={() => setTo(minutes - 1)} disabled={minutes <= bounds.min} aria-label={t.less}>
            −
          </button>
          <label className={styles.slider}>
            <span className="sg-visually-hidden">{t.setLabel}</span>
            <input type="range" min={bounds.min} max={bounds.max} step={1} value={minutes} onChange={(e) => setTo(Number(e.target.value))} />
            <span className={styles.minutesValue} aria-hidden="true">
              {fill(t.minutes, { n: minutes })}
            </span>
          </label>
          <button type="button" className={`sg-btn sg-btn--quiet ${styles.step}`} onClick={() => setTo(minutes + 1)} disabled={minutes >= bounds.max} aria-label={t.more}>
            +
          </button>
        </div>
      )}

      <div className={styles.timerActions}>
        {state.status === "idle" && (
          <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={() => act(startTimer)}>
            {t.start}
          </button>
        )}
        {state.status === "running" && (
          <button type="button" className="sg-btn sg-btn--primary" onClick={() => act(pauseTimer)}>
            {t.pause}
          </button>
        )}
        {state.status === "paused" && (
          <button type="button" className="sg-btn sg-btn--primary" onClick={() => act(startTimer)}>
            {t.resume}
          </button>
        )}
        {state.status !== "idle" && (
          <button type="button" className={`sg-btn sg-btn--ghost ${state.status === "done" ? "sg-btn--block" : ""}`} onClick={() => setTo(minutes)}>
            {t.reset}
          </button>
        )}
      </div>
    </section>
  );
}
