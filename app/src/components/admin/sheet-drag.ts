"use client";

import { useRef, type PointerEvent, type RefObject } from "react";

// A phone sheet follows the finger down from its handle (the grab bar, or the sheet's head) and closes when let go far
// enough down or with a flick; otherwise it slides back. Spread the returned props on the handle. Buttons and links in
// the handle keep their own taps. The keyboard and screen readers close it as before (Escape, "Sulge").

export function useSheetDrag(sheet: RefObject<HTMLDialogElement | null>, onClose: () => void) {
  const start = useRef<{ y: number; t: number; id: number } | null>(null);
  const offset = (e: PointerEvent<HTMLElement>) => Math.max(0, e.clientY - (start.current?.y ?? e.clientY));

  const end = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    const d = sheet.current;
    if (!s || !d || e.pointerId !== s.id) return;
    const dy = offset(e);
    const speed = dy / Math.max(1, e.timeStamp - s.t);
    start.current = null;
    d.removeAttribute("data-dragging");
    if (dy > Math.min(140, d.offsetHeight * 0.3) || (dy > 24 && speed > 0.5)) {
      // let go to close: it fades where the finger left it, then the next opening starts clean
      onClose();
      setTimeout(() => d.style.removeProperty("translate"), 400);
    } else d.style.removeProperty("translate"); // back up, by the sheet's own transition
  };

  return {
    "data-drag-handle": "",
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if ((e.target as HTMLElement).closest("a, button, input, select, textarea")) return;
      start.current = { y: e.clientY, t: e.timeStamp, id: e.pointerId };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const d = sheet.current;
      if (!start.current || !d || e.pointerId !== start.current.id) return;
      d.setAttribute("data-dragging", "");
      d.style.setProperty("translate", `0 ${offset(e)}px`);
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}
