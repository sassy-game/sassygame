"use client";

import { useLayoutEffect, useMemo, useRef, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { still } from "./motion";

// Moving a card on a phone (phone-pass 3.7): drag its block by the grip. The block follows the finger, the others step
// aside, and near the top or bottom of the screen the page scrolls along. Nothing is saved while dragging: on release
// `onDrop(key, index)` gets the block's new place, and the table moves it as the desktop's drag does (saved at once,
// put back with a note if the server says no). The arrow keys on the grip do the same one step at a time.
//
// Each block that can move is marked `data-move="<key>"`; its grip is marked `data-grip`.

/** How close to the top (under the bar) or the bottom (over the composer) of the screen the page starts to scroll. */
const EDGE_TOP = 120;
const EDGE_BOTTOM = 140;
/** The fastest the page scrolls while dragging, in px per frame. */
const MAX_SPEED = 14;

function scrollParent(el: HTMLElement): HTMLElement {
  for (let p = el.parentElement; p; p = p.parentElement) {
    const y = getComputedStyle(p).overflowY;
    if ((y === "auto" || y === "scroll") && p.scrollHeight > p.clientHeight) return p;
  }
  return (document.scrollingElement as HTMLElement) ?? document.documentElement;
}

export function useBlockDrag(list: RefObject<HTMLElement | null>, onDrop: (key: string, to: number) => void) {
  const drop = useRef(onDrop);
  useLayoutEffect(() => {
    drop.current = onDrop;
  });

  return useMemo(() => {
    const blocks = () => [...(list.current?.querySelectorAll<HTMLElement>("[data-move]") ?? [])];

    const start = (e: PointerEvent<HTMLElement>, key: string) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const els = blocks();
      const i0 = els.findIndex((el) => el.dataset.move === key);
      if (i0 < 0 || els.length < 2) return;
      e.preventDefault();
      const handle = e.currentTarget;
      handle.setPointerCapture(e.pointerId);

      const me = els[i0];
      const scroller = scrollParent(me);
      const s0 = scroller.scrollTop;
      const tops = els.map((el) => el.getBoundingClientRect().top + s0);
      const heights = els.map((el) => el.offsetHeight);
      const gap = parseFloat(getComputedStyle(me.parentElement!).rowGap) || 0;
      const h = heights[i0];
      const step = h + gap;
      const last = els.length - 1;
      const min = tops[0] - tops[i0];
      const max = tops[last] + heights[last] - h - tops[i0];
      const glide = still() ? "" : "translate var(--dur-mid) var(--ease)";
      const y0 = e.clientY;
      let y = y0;
      let to = i0;
      let frame = 0;

      me.dataset.dragging = "";
      for (const el of els) if (el !== me) el.style.transition = glide;
      navigator.vibrate?.(8);

      const place = () => {
        const dy = Math.min(max, Math.max(min, y - y0 + scroller.scrollTop - s0));
        me.style.translate = `0 ${dy}px`;
        const mid = tops[i0] + dy + h / 2;
        let t = 0;
        for (let j = 0; j <= last; j++) if (j !== i0 && tops[j] + heights[j] / 2 < mid) t++;
        if (t !== to) {
          to = t;
          navigator.vibrate?.(4);
        }
        els.forEach((el, j) => {
          if (j === i0) return;
          el.style.translate = j > i0 && j <= to ? `0 ${-step}px` : j < i0 && j >= to ? `0 ${step}px` : "";
        });
      };

      // near an edge of the screen the page scrolls, faster the closer the finger is to the edge
      const scroll = () => {
        const v = y < EDGE_TOP ? -Math.min(MAX_SPEED, (EDGE_TOP - y) / 4) : y > innerHeight - EDGE_BOTTOM ? Math.min(MAX_SPEED, (y - innerHeight + EDGE_BOTTOM) / 4) : 0;
        if (!v) {
          frame = 0;
          return;
        }
        const before = scroller.scrollTop;
        scroller.scrollTop += v;
        if (scroller.scrollTop !== before) place();
        frame = requestAnimationFrame(scroll);
      };

      const move = (ev: globalThis.PointerEvent) => {
        y = ev.clientY;
        place();
        if (!frame) frame = requestAnimationFrame(scroll);
      };

      const end = (ev: globalThis.PointerEvent) => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", end);
        handle.removeEventListener("pointercancel", end);
        cancelAnimationFrame(frame);
        delete me.dataset.dragging;
        const moved = ev.type === "pointerup" && to !== i0;
        if (moved) {
          // the table notes where every block is on screen now (translate included), then they glide from there to
          // their new places once React has moved them (useFlip), so the inline offsets go before that render
          drop.current(key, to);
          for (const el of els) el.style.transition = el.style.translate = "";
          return;
        }
        // let go where it was (or the touch was taken away): everything glides back
        for (const el of els) {
          el.style.transition = glide;
          el.style.translate = "";
        }
        setTimeout(() => els.forEach((el) => (el.style.transition = "")), 320);
      };

      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", end);
      handle.addEventListener("pointercancel", end);
    };

    const keys = (e: KeyboardEvent<HTMLElement>, key: string) => {
      if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
      e.preventDefault();
      const i = blocks().findIndex((el) => el.dataset.move === key);
      if (i < 0) return;
      drop.current(key, i + (e.key === "ArrowUp" ? -1 : 1));
      // React moves the block, which can take the focus away: give it back to the same grip
      requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-move="${CSS.escape(key)}"] [data-grip]`)?.focus());
    };

    return { start, keys };
  }, [list]);
}
