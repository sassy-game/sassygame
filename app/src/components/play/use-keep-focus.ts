"use client";

import { useEffect, useRef } from "react";

/**
 * Keyboard play: when a step replaces the button that had focus (A/B → "I'm ready"), focus would fall back to the page.
 * After each step this puts it on the step's main button (`data-main`, else the first enabled one) inside the ref.
 * A button that stays (Next) keeps its focus. Use only in parts that mount after a tap, never on page load.
 */
export function useKeepFocus<T extends HTMLElement>(step: unknown) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const active = document.activeElement;
    if (active && active !== document.body) return;
    const root = ref.current;
    const target = root?.querySelector<HTMLElement>("[data-main]:not([disabled])") ?? root?.querySelector<HTMLElement>("button:not([disabled]), a[href]");
    target?.focus({ preventScroll: true });
  }, [step]);
  return ref;
}
