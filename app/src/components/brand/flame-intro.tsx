"use client";

import { useEffect, useRef } from "react";
import { S_PATH } from "./logo";
import styles from "./flame-intro.module.css";

/**
 * Runs before the first paint (put it first in <body>): the intro plays once per visit, so the first page of a visit
 * gets `data-intro="play"` on <html> and the overlay shows from the very first frame; a reload in the same tab does not.
 */
export const FLAME_INTRO_SCRIPT =
  'try{if(!sessionStorage.getItem("sg-intro")){sessionStorage.setItem("sg-intro","1");document.documentElement.setAttribute("data-intro","play")}}catch(e){}';

/** When the drawn logo starts to leave (ms from the start), and how long the flight to the top bar takes. */
const HOLD = 1800;
const FLY = 500;
const HOLD_STILL = 900;
const FADE_STILL = 300;

/**
 * The flame intro when the site opens (19.12, the owner's note: a moving logo, with our flame). On black: a spark at the
 * tip of the S, a red line draws it, it fills from the bottom and flickers, steps aside as the name comes out from
 * behind it, then flies into its place in the top bar as the page shows (2.3 s). A tap skips it. On a device that asks
 * for less motion the logo just shows and fades. The drawing is CSS, so it starts with the page; the flight measures
 * the top bar's logo, so it lands exactly on it. Only on the site, and not while the age question is up.
 */
export function FlameIntro() {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const el = ref.current;
    if (!el || root.dataset.intro !== "play") return;
    const logo = el.querySelector<HTMLElement>("[data-part='logo']");
    const backdrop = el.querySelector<HTMLElement>("[data-part='backdrop']");
    const bloom = el.querySelector<HTMLElement>("[data-part='bloom']");
    if (!logo || !backdrop || !bloom) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      root.dataset.intro = "done";
    };

    const leave = () => {
      const duration = still ? FADE_STILL : FLY;
      backdrop.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: "ease", fill: "forwards" });
      bloom.animate([{ opacity: getComputedStyle(bloom).opacity }, { opacity: 0 }], { duration: duration * 0.8, easing: "ease", fill: "forwards" });
      const target = document.querySelector("[data-intro-target] > span")?.getBoundingClientRect();
      if (still || !target || target.width === 0) {
        logo.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: "ease", fill: "forwards" }).onfinish = finish;
        return;
      }
      const from = logo.getBoundingClientRect();
      const dx = target.left + target.width / 2 - (from.left + from.width / 2);
      const dy = target.top + target.height / 2 - (from.top + from.height / 2);
      const scale = target.width / from.width;
      logo.animate(
        [{ transform: "translate(-50%, -50%)" }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(${scale})` }],
        { duration, easing: "cubic-bezier(0.65, 0, 0.35, 1)", fill: "forwards" },
      ).onfinish = finish;
    };

    // how far the drawing (CSS, started with the page) already is: the scripts may come later than the first frame
    const drawing = el.querySelector("[data-part='line']")?.getAnimations()[0]?.currentTime;
    const elapsed = typeof drawing === "number" ? drawing : 0;
    const timer = window.setTimeout(leave, Math.max(0, (still ? HOLD_STILL : HOLD) - elapsed));

    const skip = () => {
      window.clearTimeout(timer);
      el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, easing: "ease", fill: "forwards" }).onfinish = finish;
    };
    el.addEventListener("pointerdown", skip);
    return () => {
      window.clearTimeout(timer);
      el.removeEventListener("pointerdown", skip);
    };
  }, []);

  return (
    <div ref={ref} className={styles.intro} aria-hidden="true">
      <div className={styles.backdrop} data-part="backdrop" />
      <span className={styles.bloom} data-part="bloom" />
      <span className={styles.logo} data-part="logo">
        <svg className={styles.mark} viewBox="0 0 104 140">
          <path className={styles.fill} d={S_PATH} />
          <path className={styles.line} d={S_PATH} pathLength={1} data-part="line" />
        </svg>
        <span className={styles.word}>
          <b>sassy</b>game
        </span>
      </span>
    </div>
  );
}
