"use client";

import { useState } from "react";
import styles from "./admin.module.css";

/** A button that copies a value (a code, a link) and says so for a moment. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="sg-btn sg-btn--ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone(true);
          setTimeout(() => setDone(false), 1600);
        } catch {
          setDone(false);
        }
      }}
    >
      <span aria-live="polite">{done ? "Kopeeritud" : label}</span>
    </button>
  );
}

/** A read-only value (a creator's link) with a copy button. */
export function CopyText({ value, label = "Link" }: { value: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <span className={styles.copy}>
      <input className="sg-input" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className={styles.iconBtn}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1600);
          } catch {
            setDone(false);
          }
        }}
      >
        {done ? "Kopeeritud" : "Kopeeri"}
      </button>
    </span>
  );
}
