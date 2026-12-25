"use client";

import { useEffect, useRef } from "react";

/**
 * Marks a page whose top photo runs up under the top bar (a world page, Home). While it is there, the bar is
 * see-through over the photo and turns black when pointed at (site-header.module.css). Put it first in the photo's text
 * block: once that point scrolls up to the bar, the bar is the usual one again (`data-bar-solid` on <html>), so the
 * words and the cards below never run under a see-through bar. A world page under 900px has its own phone bar (SubBar)
 * instead; Home keeps the site's bar on a phone too, see-through the same way.
 *
 * `phone`: the page's own phone bar runs over the page's colour instead (<SubBar clear>, the bundle); the site's bar on a
 * computer stays the usual one.
 *
 * The page using it moves its photo up by var(--header-h) (a world page from 900px, Home always) and makes it that much
 * taller.
 */
export function UnderBar({ phone = false }: { phone?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const mark = ref.current;
    if (!mark) return;
    const root = document.documentElement;
    const bar = document.querySelector(phone ? "[data-subbar]" : "body > header")?.getBoundingClientRect().height ?? 64;
    const watch = new IntersectionObserver(
      ([entry]) => {
        // solid once the mark has gone up past the bar; not when it is still below the fold
        const passed = !entry.isIntersecting && entry.boundingClientRect.top < (entry.rootBounds?.top ?? bar);
        root.toggleAttribute("data-bar-solid", passed);
      },
      { rootMargin: `-${Math.round(bar)}px 0px 0px 0px` },
    );
    watch.observe(mark);
    return () => {
      watch.disconnect();
      root.removeAttribute("data-bar-solid");
    };
  }, [phone]);

  return <span ref={ref} data-under-bar={phone ? undefined : ""} aria-hidden="true" style={{ position: "absolute", width: 1, height: 1 }} />;
}
