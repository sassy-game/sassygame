"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { SiteIcon } from "@/components/site/icons";
import styles from "./rail.module.css";

/** How long each step stays before the row moves on by itself. */
const STEP_MS = 5000;

export type RailTexts = { pause: string; play: string; prev: string; next: string; hint: string };

/**
 * A row of cards that moves on by itself every 5 s and starts again from the first (the store's best sellers, 19.12,
 * the owner's note). It stops while a finger or the mouse is on it or a card has the focus, and for good with the pause
 * button; a swipe (phone) or the arrows (computer) move it by hand. On a device that asks for less motion it never
 * moves by itself. The cards are the children, one <li> each; without scripts it is a plain sideways list.
 */
export function Rail({ id, title, t, children }: { id: string; title: string; t: RailTexts; children: React.ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [stops, setStops] = useState<number[]>([]);
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false);
  const [seen, setSeen] = useState(false);
  const [still, setStill] = useState(false);
  const [tick, setTick] = useState(0);

  // where each card's left edge comes to rest, so the dots and the steps match what the row can show
  const measure = useCallback(() => {
    const el = track.current;
    if (!el) return;
    const pad = parseFloat(getComputedStyle(el).paddingLeft) || 0;
    // the cards snap to the page's edge; the CSS value is off by half a scrollbar where the window shows one
    el.style.scrollPaddingInline = `${pad}px`;
    const max = el.scrollWidth - el.clientWidth;
    const lefts = Array.from(el.children, (c) => Math.min(Math.max((c as HTMLElement).offsetLeft - pad, 0), max));
    setStops(lefts.filter((x, i) => i === 0 || x - lefts[i - 1] > 2));
  }, []);

  useEffect(() => {
    const el = track.current;
    if (!el) return;
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(el);
    const view = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    view.observe(el);
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => setStill(motion.matches);
    onMotion();
    motion.addEventListener("change", onMotion);
    return () => {
      resize.disconnect();
      view.disconnect();
      motion.removeEventListener("change", onMotion);
    };
  }, [measure]);

  // the step shown follows the row as it is scrolled, by hand or by itself
  const onScroll = useCallback(() => {
    const el = track.current;
    if (!el || stops.length === 0) return;
    const x = el.scrollLeft;
    const near = stops.reduce((best, s, i) => (Math.abs(s - x) < Math.abs(stops[best] - x) ? i : best), 0);
    setAt(x >= el.scrollWidth - el.clientWidth - 2 ? stops.length - 1 : near);
  }, [stops]);

  const go = useCallback(
    (i: number) => {
      const el = track.current;
      if (!el || stops.length === 0) return;
      const n = (i + stops.length) % stops.length;
      el.scrollTo({ left: stops[n], behavior: still ? "auto" : "smooth" });
      setAt(n);
      setTick((k) => k + 1);
    },
    [stops, still],
  );

  // moves on by itself: a fresh 5 s after every step, by hand or not
  useEffect(() => {
    if (paused || held || !seen || still || stops.length < 2) return;
    const timer = window.setTimeout(() => go(at + 1), STEP_MS);
    return () => window.clearTimeout(timer);
  }, [paused, held, seen, still, stops, at, tick, go]);

  const hold = () => setHeld(true);
  const release = () => setHeld(false);

  return (
    <section className={styles.rail} aria-labelledby={id} data-still={still ? "" : undefined}>
      <div className={styles.head}>
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        <span className={styles.ctl}>
          <button type="button" className={`${styles.btn} ${styles.step}`} onClick={() => go(at - 1)} aria-label={t.prev}>
            <SiteIcon name="back" />
          </button>
          <button type="button" className={`${styles.btn} ${styles.step}`} onClick={() => go(at + 1)} aria-label={t.next}>
            <SiteIcon name="right" />
          </button>
          <button
            type="button"
            className={`${styles.btn} ${styles.auto}`}
            onClick={() => setPaused((p) => !p)}
            aria-label={paused ? t.play : t.pause}
            aria-pressed={paused}
          >
            <SiteIcon name={paused ? "play" : "pause"} filled={paused} />
          </button>
        </span>
      </div>
      <ul
        ref={track}
        className={styles.track}
        onScroll={onScroll}
        onPointerEnter={(e) => e.pointerType === "mouse" && hold()}
        onPointerLeave={(e) => e.pointerType === "mouse" && release()}
        onTouchStart={hold}
        onTouchEnd={() => {
          release();
          setTick((k) => k + 1);
        }}
        onFocus={hold}
        onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && release()}
      >
        {children}
      </ul>
      <div className={styles.foot}>
        <span className={styles.dots} aria-hidden="true">
          {stops.map((_, i) => (
            <i key={i} data-on={i === at ? "" : undefined} />
          ))}
        </span>
        <span className={`${styles.hint} ${styles.auto}`}>{t.hint}</span>
      </div>
    </section>
  );
}
