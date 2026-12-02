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
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <>
      <aside ref={ref} className={styles.inspector} data-open={open || undefined} aria-label={label} tabIndex={-1}>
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

/** A titled block of the inspector. `phoneTitle`: its name when a phone shows the inspector as a page (a pack's "Seaded"). */
export function InspectorSection({ title, phoneTitle, children }: { title: string; phoneTitle?: string; children: ReactNode }) {
  return (
    <section className={styles.inspectorSection}>
      {phoneTitle ? (
        <h3>
          <span className={styles.wideOnly}>{title}</span>
          <span className={styles.phoneOnly}>{phoneTitle}</span>
        </h3>
      ) : (
        <h3>{title}</h3>
      )}
      {children}
    </section>
  );
}
