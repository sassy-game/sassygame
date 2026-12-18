"use client";

import { useEffect, useRef } from "react";
import styles from "./sheet.module.css";

/**
 * A sheet that comes up from the bottom edge of a phone (language, menu). A real modal <dialog>: Escape and a tap on
 * the dimmed page close it, focus stays inside while it is open and returns to the opener after. A finger pulled down
 * anywhere on it closes it too (see below).
 */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // Swipe down to close (docs/design/README.md, Sheet): while the sheet is scrolled to its top, a finger pulled down
  // anywhere on it (on a link too) takes the sheet with it. Let go far enough down or with a flick and it closes, where
  // the finger left it; otherwise it slides back up. Touch events rather than pointer events, so a sheet taller than the
  // screen still scrolls and a tap on a link is still a tap. Like the admin's sheets (admin/sheet-drag.ts).
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    let pull: { x: number; y: number; t: number; dy: number; on: boolean } | null = null;
    let dragged = false;

    const start = (e: TouchEvent) => {
      dragged = false;
      const f = e.touches[0];
      pull = e.touches.length === 1 && f && d.scrollTop <= 0 ? { x: f.clientX, y: f.clientY, t: e.timeStamp, dy: 0, on: false } : null;
    };
    const move = (e: TouchEvent) => {
      const f = e.touches[0];
      if (!pull || !f) return;
      const dx = f.clientX - pull.x;
      const dy = f.clientY - pull.y;
      if (!pull.on) {
        if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return; // still a tap
        if (dy <= 0 || Math.abs(dx) > dy) {
          pull = null; // a scroll up the list or a sideways move: not a pull
          return;
        }
        pull.on = true;
        d.setAttribute("data-dragging", "");
      }
      if (e.cancelable) e.preventDefault();
      pull.dy = Math.max(0, dy);
      d.style.setProperty("translate", `0 ${pull.dy}px`);
    };
    const end = (e: TouchEvent) => {
      const p = pull;
      pull = null;
      if (!p?.on) return;
      dragged = true; // the click a pulled link may still get is not a tap
      d.removeAttribute("data-dragging");
      const speed = p.dy / Math.max(1, e.timeStamp - p.t);
      if (e.type === "touchend" && (p.dy > Math.min(140, d.offsetHeight * 0.3) || (p.dy > 24 && speed > 0.5))) {
        closeRef.current();
        setTimeout(() => d.style.removeProperty("translate"), 400); // after it has faded, so the next opening starts clean
      } else d.style.removeProperty("translate");
    };
    const click = (e: MouseEvent) => {
      if (!dragged) return;
      dragged = false;
      e.preventDefault();
      e.stopPropagation();
    };

    d.addEventListener("touchstart", start, { passive: true });
    d.addEventListener("touchmove", move, { passive: false });
    d.addEventListener("touchend", end);
    d.addEventListener("touchcancel", end);
    d.addEventListener("click", click, true);
    return () => {
      d.removeEventListener("touchstart", start);
      d.removeEventListener("touchmove", move);
      d.removeEventListener("touchend", end);
      d.removeEventListener("touchcancel", end);
      d.removeEventListener("click", click, true);
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // a tap on the dimmed page around the sheet (the dialog itself, not its content)
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className={styles.body}>
        <span className={styles.grab} aria-hidden="true" />
        {children}
      </div>
    </dialog>
  );
}
