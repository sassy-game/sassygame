"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "./icons";
import { useLinger } from "./motion";
import { usePhoneLayout } from "./phone-layout";
import { useSheetDrag } from "./sheet-drag";
import styles from "./admin.module.css";

// A list row that opens in place (docs/design/admin.md 5, `RowDetail`): a click on the row, or its chevron, shows the
// details under it; the details are only mounted while open. The open row is kept in the address (#id), so a link can
// open it. Clicks on a control inside the row (a switch, a link) do not open it. With `sheet` (orders, users), a phone
// shows the details in a sheet over the list instead (docs/design/admin.md 7).

const CONTROLS = "a, button, input, select, textarea, label, [data-no-toggle]";

export function RowDetail({
  id,
  label,
  search,
  summary,
  sheet = false,
  children,
}: {
  /** The row's anchor in the address, e.g. "kood-…". */
  id: string;
  /** What the chevron opens, for a screen reader: "Kood MARIA10". Also the sheet's title. */
  label: string;
  /** The text the list's search looks in. */
  search?: string;
  /** The row's cells. */
  summary: ReactNode;
  /** On a phone, open in a sheet over the list. */
  sheet?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const phone = usePhoneLayout();
  const inSheet = sheet && phone;
  // a closing sheet keeps its content while it slides away
  const sheetShown = useLinger(open && inSheet);

  useEffect(() => {
    const sync = () => {
      if (window.location.hash === `#${id}`) setOpen(true);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [id]);

  const show = (next: boolean) => {
    setOpen(next);
    const url = new URL(window.location.href);
    if (!next && url.hash !== `#${id}`) return;
    url.hash = next ? id : "";
    window.history.replaceState(window.history.state, "", url.hash ? url : url.pathname + url.search);
  };
  const toggle = () => show(!open);
  const drag = useSheetDrag(dialog, () => show(false));

  // the sheet is a native modal <dialog>: focus kept in it, Escape and a tap on the backdrop close it
  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    if (open && inSheet && !d.open) d.showModal();
    if ((!open || !inSheet) && d.open) d.close();
  }, [open, inSheet]);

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
        <button
          type="button"
          className={styles.rowToggle}
          aria-expanded={open}
          aria-controls={open ? bodyId : undefined}
          aria-haspopup={inSheet ? "dialog" : undefined}
          aria-label={open ? `Sulge: ${label}` : `Ava: ${label}`}
          onClick={toggle}
        >
          <Icon name={inSheet ? "right" : "down"} />
        </button>
      </div>
      {open && !inSheet ? (
        <div id={bodyId} className={styles.rowBody}>
          {children}
        </div>
      ) : null}
      {sheet ? (
        <dialog
          ref={dialog}
          className={`${styles.sheet} ${styles.rowSheet}`}
          aria-labelledby={titleId}
          onClose={(e) => {
            // React also passes on the closing of a dialog opened from inside the sheet (a question before an action)
            if (open && e.target === e.currentTarget) show(false);
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget) show(false);
          }}
        >
          {sheetShown ? (
            <div className={styles.sheetBody}>
              <div className={styles.rowSheetHead} {...drag}>
                <span className={styles.grab} aria-hidden="true" />
                <h2 id={titleId}>{label}</h2>
                <button type="button" className={styles.iconBtn} aria-label="Sulge" onClick={() => show(false)}>
                  <Icon name="x" />
                </button>
              </div>
              <div id={bodyId} className={styles.rowSheetBody}>
                {children}
              </div>
            </div>
          ) : null}
        </dialog>
      ) : null}
    </div>
  );
}
