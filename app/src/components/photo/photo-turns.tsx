"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { SiteIcon } from "@/components/site/icons";
import { Photo } from "./photo";
import type { PhotoSource } from "./photos";
import styles from "./photo-turns.module.css";

// A world's photos at the top of its page (Maria, 21.12: "3 to 5, only for the look"; canvas page b6, board 8): one after
// another every 6 s, with a slow fade and a slow zoom. The dots say how many there are and which one shows; the pause
// button stops them (anything that moves by itself for longer than 5 s can be stopped). A sideways swipe on a phone shows
// the next or the one before, as on Home's first screen (Dim, 21.12), and the 6 s start again from there. On a device
// that asks for less motion they do not move by themselves (a swipe still changes the photo) and the dots and the
// button are not shown. The photos and the controls sit in different places of the page, so they share the turn
// through a context.

const EVERY = 6000;
/** How far a finger must move sideways (px), and how much more sideways than up or down, to count as a swipe. */
const SWIPE = 48;

type Turns = { at: number; count: number; paused: boolean; toggle: () => void; step: (by: 1 | -1) => void };
const TurnsContext = createContext<Turns>({ at: 0, count: 1, paused: false, toggle: () => {}, step: () => {} });

export function PhotoTurns({ count, children }: { count: number; children: ReactNode }) {
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(true);

  useEffect(() => {
    const motion = matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => setStill(motion.matches);
    onMotion();
    motion.addEventListener("change", onMotion);
    return () => motion.removeEventListener("change", onMotion);
  }, []);

  useEffect(() => {
    if (count < 2 || paused || still) return;
    const id = setInterval(() => setAt((i) => (i + 1) % count), EVERY);
    return () => clearInterval(id);
  }, [count, paused, still, round]);

  const step = (by: 1 | -1) => {
    setAt((i) => (i + by + count) % count);
    setRound((r) => r + 1);
  };
  const value = { at, count, paused, toggle: () => setPaused((p) => !p), step };
  return <TurnsContext value={value}>{children}</TurnsContext>;
}

/** The part of the page a finger can swipe sideways to change the photo (a mouse does not; up and down still scroll). */
export function TurnSwipe({ className, children }: { className: string; children: ReactNode }) {
  const { count, step } = useContext(TurnsContext);
  const touch = useRef<{ x: number; y: number } | null>(null);
  return (
    <header
      className={`${className} ${styles.swipe}`}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") touch.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start || count < 2) return;
        const dx = e.clientX - start.x;
        if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) step(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => (touch.current = null)}
    >
      {children}
    </header>
  );
}

/** The photos, stacked: the one whose turn it is shows. One photo alone stays as it is. */
export function TurnPhotos({ photos, className, sizes }: { photos: PhotoSource[]; className: string; sizes: string }) {
  const { at } = useContext(TurnsContext);
  const turns = photos.length > 1;
  return photos.map((p, i) => (
    <Photo key={i} photo={p} className={turns ? `${className} ${styles.photo}` : className} sizes={sizes} priority={i === 0} on={turns && i === at} />
  ));
}

/** The dots and the pause button; nothing when there is only one photo. */
export function TurnControls({ pause, play, className }: { pause: string; play: string; className?: string }) {
  const { at, count, paused, toggle } = useContext(TurnsContext);
  if (count < 2) return null;
  return (
    <div className={className ? `${styles.ctl} ${className}` : styles.ctl}>
      <span className={styles.dots} aria-hidden="true">
        {Array.from({ length: count }, (_, i) => (
          <i key={i} data-on={i === at ? "" : undefined} />
        ))}
      </span>
      <button type="button" className={styles.btn} onClick={toggle} aria-label={paused ? play : pause} aria-pressed={paused}>
        <SiteIcon name={paused ? "play" : "pause"} filled={paused} />
      </button>
    </div>
  );
}
