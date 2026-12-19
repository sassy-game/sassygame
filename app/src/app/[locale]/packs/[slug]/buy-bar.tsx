"use client";

import { useEffect, useRef, type ReactNode } from "react";
import styles from "./pack.module.css";

/**
 * Phone: the price and the main action in a bar on the bottom edge, shown only while the page's own buttons (the
 * element with id `watch`) are off the screen, so the two never show at once. From 900px it is never shown: the buttons
 * sit beside the deck there.
 */
export function BuyBar({ watch, children }: { watch: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = ref.current;
    const target = document.getElementById(watch);
    if (!bar || !target) return;
    const seen = new IntersectionObserver(([entry]) => bar.toggleAttribute("data-shown", !entry.isIntersecting));
    seen.observe(target);
    return () => seen.disconnect();
  }, [watch]);

  return (
    <div ref={ref} className={styles.buyBar}>
      {children}
    </div>
  );
}
