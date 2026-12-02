"use client";

import { useEffect, useRef } from "react";
import styles from "./sheet.module.css";

/**
 * A sheet that comes up from the bottom edge of a phone (language, menu). A real modal <dialog>: Escape and a tap on
 * the dimmed page close it, focus stays inside while it is open and returns to the opener after.
 */
export function Sheet({ open, onClose, label, children }: { open: boolean; onClose: () => void; label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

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
