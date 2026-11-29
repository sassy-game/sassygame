"use client";

import { useState, type ReactNode } from "react";
import styles from "./admin.module.css";

/**
 * A row of an ordered list (a card) with its buttons and an editor that opens under it. The editor is only mounted
 * while open, so a pack with hundreds of cards keeps a small page.
 */
export function ListItem({ no, summary, actions, editor }: { no: number; summary: ReactNode; actions: ReactNode; editor: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={styles.item} data-open={open || undefined}>
      <div className={styles.itemRow}>
        <span className={styles.itemNo}>{no}</span>
        <div className={styles.itemMain}>{summary}</div>
        <div className={styles.itemActions}>
          <button type="button" className={styles.iconBtn} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Sulge" : "Muuda"}
          </button>
          {actions}
        </div>
      </div>
      {open ? <div className={styles.itemEditor}>{editor}</div> : null}
    </li>
  );
}
