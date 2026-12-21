"use client";

import { useRef } from "react";

/** How far a finger must move sideways (px) before it counts as a swipe, and how much more sideways than up or down. */
const DISTANCE = 56;
const SIDEWAYS = 1.5;

/**
 * A card deck you can swipe (Maria, 20.12: "libistage edasi"): left for the next card, right for the one before. Spread
 * the returned handlers on the area of the card; up and down still scroll the page (touch-action: pan-y in the CSS).
 * The Back and Next buttons stay for everyone who does not swipe.
 */
export function useSwipe(onNext: () => void, onBack: () => void) {
  const from = useRef<{ x: number; y: number; id: number } | null>(null);
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (e.isPrimary) from.current = { x: e.clientX, y: e.clientY, id: e.pointerId };
    },
    onPointerUp: (e: React.PointerEvent) => {
      const start = from.current;
      from.current = null;
      if (!start || start.id !== e.pointerId) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (Math.abs(dx) < DISTANCE || Math.abs(dx) < Math.abs(dy) * SIDEWAYS) return;
      if (dx < 0) onNext();
      else onBack();
    },
    onPointerCancel: () => {
      from.current = null;
    },
  };
}
