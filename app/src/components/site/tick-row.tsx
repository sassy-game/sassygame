import type { ReactNode } from "react";
import styles from "./tick-row.module.css";

/** A tick box with its sentence; the whole row is the control. `framed`: in a box of its own, red when `missing`. */
export function TickRow({
  checked,
  onChange,
  name,
  small,
  framed,
  missing,
  describedBy,
  children,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  name?: string;
  /** A smaller line under the sentence. */
  small?: ReactNode;
  framed?: boolean;
  missing?: boolean;
  describedBy?: string;
  children: ReactNode;
}) {
  return (
    <label className={`${styles.agree} ${framed ? styles.framed : ""}`} data-missing={missing || undefined}>
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        aria-invalid={missing || undefined}
        aria-describedby={describedBy}
      />
      <span className={styles.box} aria-hidden="true">
        <svg viewBox="0 0 24 24" width="16" height="16">
          <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </span>
      <span>
        {children}
        {small ? <small className={styles.optional}>{small}</small> : null}
      </span>
    </label>
  );
}
