"use client";

import { useEffect, useId, useRef } from "react";
import { moveOnto } from "@/domain/admin/order";
import type { ActionResult } from "./action-result";
import { useSaveHub } from "./save-hub";
import styles from "./admin.module.css";

// Order by dragging the handle or with Alt+↑ / Alt+↓ (docs/design/admin.md 5), for a RowList whose rows carry
// data-sort-id and a handle marked data-grip. The new order shows at once (CSS `order` on the rows, so React's DOM is not
// touched) and is saved on drop; when the server's order arrives the CSS order goes again. A failed save puts the rows
// back and the top bar says so. Hidden rows (the search) are skipped by the keys.

type Move = (id: string, targetId: string) => Promise<ActionResult>;

export function SortRows({ listId, move, label = "Rida" }: { listId: string; move: Move; label?: string }) {
  const hub = useSaveHub();
  const hubId = useId();
  const moveRef = useRef(move);
  useEffect(() => {
    moveRef.current = move;
  }, [move]);
  useEffect(() => () => hub?.remove(hubId), [hub, hubId]);

  useEffect(() => {
    const list = document.getElementById(listId);
    if (!list) return;
    list.dataset.sortable = "";
    const rows = () => [...list.querySelectorAll<HTMLElement>(":scope > [data-sort-id]")];
    const shownOrder = () =>
      rows()
        .map((r, i) => ({ r, i, o: r.style.order === "" ? i : Number(r.style.order) }))
        .sort((a, b) => a.o - b.o)
        .map((x) => x.r);
    let dragId: string | null = null;
    let expected: string[] | null = null;
    let fallback: number | undefined;
    let live: HTMLElement | null = null;

    const clear = () => {
      window.clearTimeout(fallback);
      expected = null;
      for (const r of rows()) r.style.order = "";
      // React may have moved the focused row: give the focus back
      if (live && document.activeElement !== live && live.isConnected) live.focus({ preventScroll: true });
      live = null;
    };
    // the server's order has arrived when the rows stand in the order we showed
    const watch = new MutationObserver(() => {
      if (expected && rows().map((r) => r.dataset.sortId).join() === expected.join()) clear();
    });
    watch.observe(list, { childList: true });

    const report = (kind: "saving" | "saved" | "failed", retry = () => {}, session?: boolean) =>
      hub?.set(hubId, { kind, at: Date.now(), message: "Järjekorda ei õnnestunud muuta.", manual: true, session, retry, flush: () => {} });

    const run = (id: string, target: string) => {
      const ids = shownOrder().map((r) => r.dataset.sortId!);
      const next = moveOnto(ids, id, target);
      if (!next) return;
      const byId = new Map(rows().map((r) => [r.dataset.sortId!, r]));
      next.forEach((x, i) => {
        const r = byId.get(x);
        if (r) r.style.order = String(i);
      });
      expected = next;
      live = document.activeElement instanceof HTMLElement && list.contains(document.activeElement) ? document.activeElement : null;
      report("saving");
      let session = false;
      moveRef
        .current(id, target)
        .then((r) => {
          session = !!r?.session;
          if (!r?.ok) throw new Error();
          report("saved");
          // in case the list did not change (the same order came back), do not wait for ever
          fallback = window.setTimeout(clear, 4000);
        })
        .catch(() => {
          clear();
          report("failed", () => run(id, target), session);
        });
    };

    const rowOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>("[data-sort-id]") : null);
    const onPointerDown = (e: PointerEvent) => {
      const grip = e.target instanceof Element ? e.target.closest("[data-grip]") : null;
      const row = rowOf(e.target);
      if (grip && row) row.draggable = true;
    };
    const onPointerUp = () => {
      for (const r of rows()) r.draggable = false;
    };
    const onDragStart = (e: DragEvent) => {
      const row = rowOf(e.target);
      if (!row?.draggable) return;
      dragId = row.dataset.sortId!;
      row.dataset.dragging = "";
      e.dataTransfer?.setData("text/plain", dragId);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
    };
    const unmark = () => {
      for (const r of rows()) {
        delete r.dataset.over;
        delete r.dataset.dragging;
      }
    };
    const onDragOver = (e: DragEvent) => {
      const row = rowOf(e.target);
      if (!dragId || !row) return;
      e.preventDefault();
      for (const r of rows()) if (r !== row) delete r.dataset.over;
      if (row.dataset.sortId !== dragId) row.dataset.over = "";
    };
    const onDrop = (e: DragEvent) => {
      const row = rowOf(e.target);
      e.preventDefault();
      if (dragId && row && row.dataset.sortId !== dragId) run(dragId, row.dataset.sortId!);
      dragId = null;
      unmark();
    };
    const onDragEnd = () => {
      dragId = null;
      unmark();
      onPointerUp();
    };
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
      const row = rowOf(e.target);
      if (!row) return;
      const order = shownOrder().filter((r) => !r.hidden);
      const i = order.indexOf(row);
      const target = order[i + (e.key === "ArrowUp" ? -1 : 1)];
      e.preventDefault();
      if (target) run(row.dataset.sortId!, target.dataset.sortId!);
    };

    list.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);
    list.addEventListener("dragstart", onDragStart);
    list.addEventListener("dragover", onDragOver);
    list.addEventListener("drop", onDrop);
    list.addEventListener("dragend", onDragEnd);
    list.addEventListener("keydown", onKey);
    return () => {
      watch.disconnect();
      window.clearTimeout(fallback);
      delete list.dataset.sortable;
      list.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);
      list.removeEventListener("dragstart", onDragStart);
      list.removeEventListener("dragover", onDragOver);
      list.removeEventListener("drop", onDrop);
      list.removeEventListener("dragend", onDragEnd);
      list.removeEventListener("keydown", onKey);
    };
  }, [listId, hub, hubId]);

  return (
    <p className={styles.visuallyHidden} id={`${listId}-sort-help`}>
      {label}: järjekorda muudad, kui lohistad käepidemest või vajutad Alt ja nooleklahvi üles või alla.
    </p>
  );
}
