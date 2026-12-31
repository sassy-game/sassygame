"use client";

import { useEffect, useId, useRef, useState, useTransition, type KeyboardEvent } from "react";
import type { ContentStatus, PublishChecks } from "@/domain/admin/publish";
import type { QuietResult } from "@/app/admin/_lib/action";
import type { ActionResult } from "@/components/admin/action-result";
import { useConfirm } from "@/components/admin/confirm-dialog";
import { Icon } from "@/components/admin/icons";
import { statusLabel, StatusDialogs } from "@/components/admin/publish";
import styles from "@/components/admin/admin.module.css";

// A pack row's menu in the packs list (docs/design/admin.md 6.2): Proovi läbi (admin-f.md 7), Poe leht, Avalda / Peida poest, Kustuta.
// The status change opens the same dialog as the editor's status button. Arrow keys move in the menu, Escape closes it.

export function PackRowMenu({
  title,
  status,
  previewHref,
  storeHref,
  deleteBlocked,
  checks,
  setStatus,
  remove,
  moveUp,
  moveDown,
}: {
  title: string;
  status: ContentStatus;
  previewHref: string;
  storeHref: string | null;
  /** Why the pack cannot be deleted, or null. */
  deleteBlocked: string | null;
  checks: () => Promise<QuietResult<PublishChecks>>;
  setStatus: (status: ContentStatus) => Promise<ActionResult>;
  remove: () => Promise<ActionResult>;
  /** To the place above or below in the list as it is shown; null at its end. On a phone the only way: it has no drag. */
  moveUp: (() => Promise<ActionResult>) | null;
  moveDown: (() => Promise<ActionResult>) | null;
}) {
  const [open, setOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [ask, dialog] = useConfirm();
  const box = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')?.focus({ preventScroll: true });
    // low on the screen it opens upwards, where there is room; otherwise the page moves until the whole menu shows
    const panel = box.current?.querySelector<HTMLElement>('[role="menu"]');
    if (box.current && panel) {
      const button = box.current.getBoundingClientRect();
      const bars = 84;
      const fits = button.bottom + panel.offsetHeight + bars <= window.innerHeight;
      box.current.toggleAttribute("data-up", !fits && button.top - bars >= panel.offsetHeight);
      panel.scrollIntoView({ block: "nearest" });
    }
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const close = (focusButton = true) => {
    setOpen(false);
    if (focusButton) box.current?.querySelector<HTMLElement>("[aria-haspopup]")?.focus();
  };

  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]:not([aria-disabled="true"])')];
    const i = items.indexOf(document.activeElement as HTMLElement);
    if (e.key === "Escape") {
      e.preventDefault();
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      items[e.key === "Home" ? 0 : items.length - 1]?.focus();
    } else if (e.key === "Tab") close(false);
  };

  const del = async () => {
    close(false);
    const answer = await ask({ title: `Kustutada „${title}“?`, body: "Pakk koos kaartide ja stsenaariumidega kustutatakse jäädavalt.", confirmLabel: "Kustuta", danger: true });
    if (answer.yes) run(remove);
  };

  const run = (work: () => Promise<ActionResult>) => {
    setError(null);
    start(async () => {
      try {
        const r = await work();
        if (!r.ok) setError(Object.values(r.errors ?? {})[0] ?? "Ei õnnestunud.");
      } catch {
        setError("Ei õnnestunud. Kontrolli ühendust.");
      }
    });
  };

  return (
    <div className={styles.rowMenu} ref={box} data-no-toggle>
      <button
        type="button"
        className={styles.iconBtn}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={`Toimingud: ${title}`}
        disabled={pending}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon name="more" />
      </button>
      {open ? (
        <div id={menuId} role="menu" aria-label={title} className={styles.menuPanel} onKeyDown={onMenuKey}>
          <a role="menuitem" href={previewHref} onClick={() => close(false)}>
            Proovi läbi
          </a>
          {storeHref ? (
            <a role="menuitem" href={storeHref} target="_blank" rel="noreferrer" onClick={() => close(false)}>
              Poe leht ↗
            </a>
          ) : (
            <span role="menuitem" aria-disabled="true">
              Poe leht <small>(avaldamata)</small>
            </span>
          )}
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              close(false);
              setStatusOpen(true);
            }}
          >
            {statusLabel("pack", status)}
          </button>
          {[
            [moveUp, "Liiguta üles"] as const,
            [moveDown, "Liiguta alla"] as const,
          ].map(([go, label]) =>
            go ? (
              <button
                key={label}
                type="button"
                role="menuitem"
                onClick={() => {
                  close();
                  run(go);
                }}
              >
                {label}
              </button>
            ) : null,
          )}
          <button type="button" role="menuitem" data-danger aria-disabled={deleteBlocked ? "true" : undefined} onClick={deleteBlocked ? undefined : del}>
            Kustuta
          </button>
          {deleteBlocked ? <p className={styles.menuNote}>{deleteBlocked}</p> : null}
        </div>
      ) : null}
      <StatusDialogs what="pack" status={status} checks={checks} setStatus={setStatus} open={statusOpen} onClose={() => setStatusOpen(false)} />
      {dialog}
      {error ? (
        <span className={styles.inlineError} role="alert">
          {error}
        </span>
      ) : null}
    </div>
  );
}
