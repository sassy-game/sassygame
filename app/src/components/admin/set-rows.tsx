"use client";

import { useRef, useState } from "react";
import { markFormChanged } from "./form-change";
import { FieldError } from "./fields";
import { useRestore } from "./use-restore";
import styles from "./admin.module.css";

// Settings as rows (canvas "E-mails", board 17): what it is and what it does on the left, the control on the right.
// For an autosave form; nothing here is typed.

/** A switch in a form; the line under its name says what the state means. */
export function SwitchRow({ name, label, defaultChecked, on, off }: { name: string; label: string; defaultChecked: boolean; on: string; off: string }) {
  const [checked, setChecked] = useState(defaultChecked);
  const row = useRef<HTMLDivElement>(null);
  useRestore(row, (values) => {
    const kept = values(name);
    if (kept) setChecked(kept.length > 0);
  });
  return (
    <div className={`sg-field ${styles.setRow}`} ref={row}>
      <span>
        <strong>{label}</strong>
        <small>{checked ? on : off}</small>
        <FieldError name={name} />
      </span>
      <label className={styles.switch}>
        <input type="checkbox" role="switch" name={name} defaultChecked={defaultChecked} aria-label={label} onChange={(e) => setChecked(e.target.checked)} />
        <span aria-hidden="true" />
      </label>
    </div>
  );
}

/** A number chosen with − and +. `unit`: "%", or the word for one and for many ("päev", "päeva"). */
export function StepperRow({
  name,
  label,
  hint,
  defaultValue,
  min,
  max,
  step,
  unit,
}: {
  name: string;
  label: string;
  hint: string;
  defaultValue: number;
  min: number;
  max: number;
  step: number;
  unit: "%" | readonly [string, string];
}) {
  const [value, setValue] = useState(defaultValue);
  const input = useRef<HTMLInputElement>(null);
  useRestore(input, (values) => {
    const n = Number(values(name)?.[0] ?? NaN);
    if (n >= min && n <= max) setValue(n);
  });
  const said = unit === "%" ? `${value}%` : `${value} ${value === 1 ? unit[0] : unit[1]}`;
  const go = (by: number) => {
    const next = Math.min(max, Math.max(min, value + by));
    if (next === value) return;
    setValue(next);
    // the form reads the field itself, so it must be right before the change is told
    if (input.current) input.current.value = String(next);
    markFormChanged(input.current);
  };
  return (
    <div className={`sg-field ${styles.setRow}`} role="group" aria-label={label}>
      <span>
        <strong>{label}</strong>
        <small>{hint}</small>
        <FieldError name={name} />
      </span>
      <span className={styles.stepper}>
        <input ref={input} type="hidden" name={name} value={value} />
        <button type="button" aria-label="Vähem" disabled={value <= min} onClick={() => go(-step)}>
          −
        </button>
        <output aria-live="polite">{said}</output>
        <button type="button" aria-label="Rohkem" disabled={value >= max} onClick={() => go(step)}>
          +
        </button>
      </span>
    </div>
  );
}
