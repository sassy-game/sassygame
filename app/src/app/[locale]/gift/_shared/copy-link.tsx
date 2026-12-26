"use client";

import { useRef, useState } from "react";
import styles from "./present.module.css";

/** A value to pass on (the present's link, a card's code) and the button that copies it, which says so for a moment. */
export function CopyLink({ value, label, copy, copied }: { value: string; label: string; copy: string; copied: string }) {
  const [done, setDone] = useState(false);
  const box = useRef<HTMLInputElement>(null);
  return (
    <div className={styles.copyRow}>
      <input ref={box} className="sg-input" readOnly value={value} aria-label={label} onFocus={(e) => e.currentTarget.select()} />
      <button
        type="button"
        className="sg-btn sg-btn--ghost"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setDone(true);
            setTimeout(() => setDone(false), 1800);
          } catch {
            // the browser does not let it: the text is selected, so it can be copied by hand
            box.current?.select();
          }
        }}
      >
        <span aria-live="polite">{done ? copied : copy}</span>
      </button>
    </div>
  );
}
