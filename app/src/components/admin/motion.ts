"use client";

import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

// The admin's motion in code (docs/design/admin.md 1.1). The timings are the desk's tokens (--dur-*, --ease in
// admin.module.css), read from the page so CSS and code move alike. With "less motion" asked for, nothing slides or
// glides: things only fade.

export const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** A length or time token as a number: px, or ms (the CSS minifier may write 280ms as .28s). */
const token = (el: Element, name: string, fallback: number) => {
  const raw = getComputedStyle(el).getPropertyValue(name).trim();
  const n = parseFloat(raw);
  if (Number.isNaN(n)) return fallback;
  return raw.endsWith("s") && !raw.endsWith("ms") ? n * 1000 : n;
};
const ease = (el: Element) => getComputedStyle(el).getPropertyValue("--ease").trim() || "ease-out";

/** How long a closing dialog or sheet keeps its content on screen (the desk's --dur-mid). */
export const EXIT_MS = 200;

/**
 * True while `open`, and for a moment after it turns false, so a closing dialog or sheet still has its content while
 * it fades or slides away.
 */
export function useLinger(open: boolean, ms = EXIT_MS) {
  const [linger, setLinger] = useState(open);
  if (open && !linger) setLinger(true);
  useEffect(() => {
    if (open || !linger) return;
    const t = setTimeout(() => setLinger(false), ms);
    return () => clearTimeout(t);
  }, [open, linger, ms]);
  return open || linger;
}

/**
 * Smooth reordering (FLIP): call the returned `snap()` right before a change that moves, adds or removes items of
 * `list` (each item marked with `data-flip="<key>"`). After React has put them in their new places, each one glides
 * from where it was; a new one fades in. Items off screen are left alone.
 */
export function useFlip(list: RefObject<HTMLElement | null>) {
  const before = useRef<Map<string, number> | null>(null);
  const snap = () => {
    const el = list.current;
    if (!el) return;
    const tops = new Map<string, number>();
    for (const n of el.querySelectorAll<HTMLElement>("[data-flip]")) tops.set(n.dataset.flip!, n.getBoundingClientRect().top);
    before.current = tops;
  };
  // every commit: does nothing unless snap() was called for it
  useLayoutEffect(() => {
    const tops = before.current;
    const el = list.current;
    before.current = null;
    if (!tops || !el || typeof el.animate !== "function") return;
    const calm = still();
    const glide = token(el, "--dur-slow", 280);
    const fade = token(el, "--dur-mid", 200);
    const curve = ease(el);
    const lift = calm ? 0 : token(el, "--lift", 8);
    const screen = window.innerHeight;
    for (const n of el.querySelectorAll<HTMLElement>("[data-flip]")) {
      const now = n.getBoundingClientRect();
      if (now.bottom < 0 || now.top > screen) continue;
      const was = tops.get(n.dataset.flip!);
      if (was === undefined) {
        n.animate([{ opacity: 0, transform: `translateY(${-lift}px)` }, { opacity: 1, transform: "none" }], { duration: fade, easing: curve });
        continue;
      }
      const dy = was - now.top;
      if (calm || Math.abs(dy) < 1) continue;
      n.animate([{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: glide, easing: curve });
    }
  });
  return snap;
}
