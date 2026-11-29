"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// A list row that opens in place (docs/design/admin.md 5, `RowDetail`): a click on the row, or its chevron, shows the
// details under it; the details are only mounted while open. The open row is kept in the address (#id), so a link can
// open it and the back button closes it. Clicks on a control inside the row (a switch, a link) do not open it.

const CONTROLS = "a, button, input, select, textarea, label, [data-no-toggle]";

export function RowDetail({
  id,
  label,
  search,
  summary,
  children,
}: {
  /** The row's anchor in the address, e.g. "kood-…". */
  id: string;
  /** What the chevron opens, for a screen reader: "Kood MARIA10". */
  label: string;
  /** The text the list's search looks in. */
  search?: string;
  /** The row's cells. */
  summary: ReactNode;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [id]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    const url = new URL(window.location.href);
    url.hash = next ? id : "";
    window.history.replaceState(window.history.state, "", url.hash ? url : url.pathname + url.search);
  };

  return (
    <div className={styles.rowItem} id={id} data-open={open || undefined} data-search={search?.toLowerCase()}>
      <div
        className={styles.rowLine}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest(CONTROLS)) return;
          toggle();
        }}
      >
        {summary}
        <button type="button" className={styles.rowToggle} aria-expanded={open} aria-controls={bodyId} aria-label={open ? `Sulge: ${label}` : `Ava: ${label}`} onClick={toggle}>
          <Icon name="down" />
        </button>
      </div>
      {open ? (
        <div id={bodyId} className={styles.rowBody}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
