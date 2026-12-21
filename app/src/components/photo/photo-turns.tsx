"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { SiteIcon } from "@/components/site/icons";
import { Photo } from "./photo";
import type { PhotoSource } from "./photos";
import styles from "./photo-turns.module.css";

// A world's photos at the top of its page (Maria, 21.12: "3 to 5, only for the look"; canvas page b6, board 8): one after
// another every 6 s, with a slow fade and a slow zoom. The dots say how many there are and which one shows; the pause
// button stops them (anything that moves by itself for longer than 5 s can be stopped). On a device that asks for less
// motion the first photo stays and the dots and the button are not shown. The photos and the controls sit in different
// places of the page, so they share the turn through a context.

const EVERY = 6000;

type Turns = { at: number; count: number; paused: boolean; toggle: () => void };
const TurnsContext = createContext<Turns>({ at: 0, count: 1, paused: false, toggle: () => {} });

export function PhotoTurns({ count, children }: { count: number; children: ReactNode }) {
  const [at, setAt] = useState(0);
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
  }, [count, paused, still]);

  const value = { at: still ? 0 : at, count, paused, toggle: () => setPaused((p) => !p) };
  return <TurnsContext value={value}>{children}</TurnsContext>;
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
