"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// The right column of an editor (docs/design/admin.md 6.3): settings, cover, address, delete. From 1280px wide it stands
// beside the content; narrower, it is a drawer behind the "Seaded" button in the page head. Its forms stay mounted
// either way, so nothing typed is lost when the drawer closes.

const EVENT = "sg:inspector";

export function InspectorToggle() {
  return (
    <button type="button" className={`sg-btn sg-btn--ghost ${styles.inspectorToggle}`} onClick={() => window.dispatchEvent(new Event(EVENT))}>
      <Icon name="sliders" size={17} />
      Seaded
    </button>
  );
}

export function Inspector({ children, label = "Seaded" }: { children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const toggle = () => setOpen((o) => !o);
    window.addEventListener(EVENT, toggle);
    return () => window.removeEventListener(EVENT, toggle);
  }, []);
  useEffect(() => {
    if (!open) return;
    const box = ref.current;
    const from = document.activeElement;
    box?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key !== "Tab" || !box) return;
      // the page behind the drawer cannot be reached until it is closed
      const stops = [...box.querySelectorAll<HTMLElement>("a[href], button, input, select, textarea, summary")].filter((x) => x.tabIndex >= 0 && x.checkVisibility());
      const [first, last] = [stops[0], stops.at(-1)];
      const at = document.activeElement;
      if (e.shiftKey ? at === first || at === box : at === last) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      } else if (!box.contains(at)) {
        e.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      if (from instanceof HTMLElement && box?.contains(document.activeElement)) from.focus();
    };
  }, [open]);
  return (
    <>
      <aside ref={ref} className={styles.inspector} data-open={open || undefined} aria-label={label} role={open ? "dialog" : undefined} aria-modal={open || undefined} tabIndex={-1}>
        <div className={styles.inspectorHead}>
          <h2>{label}</h2>
          <button type="button" className={styles.iconBtn} aria-label="Sulge" onClick={() => setOpen(false)}>
            <Icon name="x" size={16} />
          </button>
        </div>
        {children}
      </aside>
      {open ? <div className={styles.scrim} aria-hidden="true" onClick={() => setOpen(false)} /> : null}
    </>
  );
}

/** A titled block of the inspector. */
export function InspectorSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className={styles.inspectorSection}>
      <h2>{title}</h2>
      {children}
    </section>
  );
}
