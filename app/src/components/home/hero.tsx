"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { UnderBar } from "@/components/site/under-bar";
import styles from "./hero.module.css";
import { EmojiText } from "@/components/content/emoji-text";

export type HeroSlide = {
  /** What the bar under the slides calls it (on a computer it is written under the bar). */
  name: string;
  kicker: string;
  title: string;
  /** "world": the name of a world or a pack, in Oswald capitals; "line": the main message. */
  look: "line" | "world";
  lead: string;
  cta: { href: string; label: string; play?: boolean };
  browse?: { href: string; label: string };
  photo: PhotoSource;
  /** the Game Room: its red light over the photo */
  red?: boolean;
};

export type HeroTexts = { label: string; pause: string; play: string; prev: string; next: string; goTo: string };

/**
 * The first screen of the home page (19.12, the owner's note: slides, to show the worlds and the packs): the main
 * message, the three worlds, then the packs the owner marked as featured. Each slide is a full photo with its words; a new
 * one every 6 s with a slow zoom and a cross-fade. The bars under the words show which one and how long; a tap on a bar
 * jumps to it, a swipe (phone) or the arrows (computer) move by one, the pause button stops it. On a device that asks for
 * less motion the slides change with a plain fade. The photo runs up under the see-through top bar (UnderBar).
 * Without scripts the first slide shows, as the one-photo hero before it.
 */
export function Hero({ slides, t }: { slides: HeroSlide[]; t: HeroTexts }) {
  const [at, setAt] = useState(0);
  const [round, setRound] = useState(0);
  const [paused, setPaused] = useState(false);
  const [seen, setSeen] = useState(true);
  const root = useRef<HTMLElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const n = slides.length;

  const go = useCallback(
    (i: number) => {
      setAt(((i % n) + n) % n);
      setRound((r) => r + 1);
    },
    [n],
  );

  // the slides stand still while the first screen is scrolled away or the tab is hidden
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const view = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.25 });
    view.observe(el);
    return () => view.disconnect();
  }, []);

  const running = !paused && seen && n > 1;
  const label = (i: number) => t.goTo.replace("{n}", String(i + 1)).replace("{name}", slides[i].name);

  return (
    <section
      ref={root}
      className={styles.hero}
      aria-roledescription="carousel"
      aria-label={t.label}
      data-running={running ? "" : undefined}
      onPointerDown={(e) => {
        if (e.pointerType !== "mouse") touch.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const start = touch.current;
        touch.current = null;
        if (!start || n < 2) return;
        const dx = e.clientX - start.x;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - start.y) * 1.5) go(at + (dx < 0 ? 1 : -1));
      }}
      onPointerCancel={() => (touch.current = null)}
    >
      {slides.map((s, i) => (
        <div
          key={i}
          className={styles.slide}
          data-on={i === at ? "" : undefined}
          data-red={s.red ? "" : undefined}
          aria-roledescription="slide"
          aria-label={label(i)}
          aria-hidden={i === at ? undefined : true}
          inert={i !== at}
        >
          <Photo
            photo={s.photo}
            className={styles.photo}
            sizes="100vw"
            wideFrom={i === 0 ? "(min-width: 900px)" : undefined}
            priority={i === 0}
          />
          <div className={styles.text}>
            <span className={`sg-kicker ${styles.kicker}`}>{s.kicker}</span>
            {i === 0 ? (
              <h1 className={s.look === "world" ? `sg-title ${styles.name}` : styles.title}><EmojiText text={s.title} /></h1>
            ) : (
              <h2 className={s.look === "world" ? `sg-title ${styles.name}` : styles.title}><EmojiText text={s.title} /></h2>
            )}
            <p className={styles.lead}><EmojiText text={s.lead} /></p>
            <div className={styles.actions}>
              <Link className="sg-btn sg-btn--primary" href={s.cta.href}>
                {s.cta.play ? <SiteIcon name="play" /> : null}
                {s.cta.label}
              </Link>
              {s.browse ? (
                <Link className={`sg-btn sg-btn--text ${styles.browse}`} href={s.browse.href}>
                  {s.browse.label}
                  <SiteIcon name="arrow" />
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      ))}

      <div className={styles.controls}>
        <UnderBar />
        {n > 1 ? (
          <>
            <div className={styles.bars}>
              {slides.map((s, i) => (
                <button
                  key={i}
                  type="button"
                  className={styles.bar}
                  data-state={i < at ? "done" : i === at ? "on" : undefined}
                  aria-current={i === at ? "true" : undefined}
                  aria-label={label(i)}
                  onClick={() => go(i)}
                >
                  <i>
                    {/* the current bar fills in 6 s; when it is full the next slide comes (a new key starts it again) */}
                    <b key={i === at ? `on-${round}` : "off"} onAnimationEnd={i === at ? () => go(at + 1) : undefined} />
                  </i>
                  <span className={styles.barName}><EmojiText text={s.name} /></span>
                </button>
              ))}
            </div>
            <span className={styles.ctl}>
              <button type="button" className={`${styles.btn} ${styles.step}`} onClick={() => go(at - 1)} aria-label={t.prev}>
                <SiteIcon name="back" />
              </button>
              <button type="button" className={`${styles.btn} ${styles.step}`} onClick={() => go(at + 1)} aria-label={t.next}>
                <SiteIcon name="right" />
              </button>
              <button type="button" className={styles.btn} onClick={() => setPaused((p) => !p)} aria-label={paused ? t.play : t.pause} aria-pressed={paused}>
                <SiteIcon name={paused ? "play" : "pause"} filled={paused} />
              </button>
            </span>
          </>
        ) : null}
      </div>
    </section>
  );
}
