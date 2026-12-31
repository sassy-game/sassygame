"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { useLinger } from "./motion";
import styles from "./admin.module.css";

// The admin's modal: a native <dialog> (focus trap, Escape, backdrop), centred on a wide screen and a sheet from the
// bottom on a phone. A click on the backdrop closes it. The actions sit at the bottom, the main one last.

export function Dialog({
  open,
  onClose,
  title,
  children,
  actions,
  busy = false,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  /** Something is under way whose answer is shown here: Escape does not close it. */
  busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  // closing: the content stays while the dialog fades (or the sheet slides) away
  const shown = useLinger(open);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby={titleId}
      onCancel={(e) => {
        if (busy) e.preventDefault();
      }}
      onClose={() => {
        // Chrome lets a second Escape through all the same
        if (busy) ref.current?.showModal();
        else onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      {shown ? (
        <div className={styles.dialogBody}>
          <h2 id={titleId}>{title}</h2>
          {children}
          {actions ? <div className={styles.dialogActions}>{actions}</div> : null}
        </div>
      ) : null}
    </dialog>
  );
}
