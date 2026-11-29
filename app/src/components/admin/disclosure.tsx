"use client";

import { useState, type ReactNode } from "react";
import styles from "./admin.module.css";

/**
 * A <details> that keeps its own open state: a save that renders the page again does not close it (fast card entry
 * keeps its form open). `defaultOpen` only decides how it starts.
 */
export function Disclosure({ summary, defaultOpen = false, className, children }: { summary: ReactNode; defaultOpen?: boolean; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <details className={`${styles.details} ${className ?? ""}`} open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{summary}</summary>
      <div>{children}</div>
    </details>
  );
}
