"use client";

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import type { ActionResult } from "./action-result";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// "+ Uus kood", "+ Uus looja" (docs/design/admin.md 2.3): a row at the top of the list with one field. The record is
// made when the field is left (or Enter) with a valid value, and its row opens. Escape or "Loobu" closes it unsaved.
// The button sits in the page head and opens the row through an event, so the two can live apart.

const EVENT = "sg:new-row";

/** `bar` makes it the phone top bar's 44 px "+", with `bar` as its name. */
export function NewRowButton({ list, children, bar }: { list: string; children?: ReactNode; bar?: string }) {
  const open = () => window.dispatchEvent(new CustomEvent(EVENT, { detail: list }));
  return bar ? (
    <button type="button" className={styles.barPlus} aria-label={bar} title={bar} onClick={open}>
      <Icon name="plus" size={22} />
    </button>
  ) : (
    <button type="button" className="sg-btn sg-btn--primary" onClick={open}>
      {children}
    </button>
  );
}

export function NewRow({
  list,
  label,
  hint,
  placeholder,
  maxLength,
  valid,
  transform,
  create,
}: {
  list: string;
  label: string;
  hint?: string;
  placeholder?: string;
  maxLength?: number;
  /** When the value is worth sending (no request for a half-typed one). */
  valid: (v: string) => boolean;
  transform?: (v: string) => string;
  create: (value: string) => Promise<ActionResult>;
}) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement>(null);
  const sent = useRef<string | null>(null);
  /** "Loobu" is being pressed: Safari does not say so when the field loses the focus */
  const leaving = useRef(false);
  const id = useId();

  useEffect(() => {
    const onOpen = (e: Event) => {
      if ((e as CustomEvent).detail !== list) return;
      setOpen(true);
      setError(null);
      requestAnimationFrame(() => ref.current?.focus());
    };
    window.addEventListener(EVENT, onOpen);
    if (window.location.hash === "#uus") onOpen(new CustomEvent(EVENT, { detail: list }));
    return () => window.removeEventListener(EVENT, onOpen);
  }, [list]);

  const close = () => {
    setOpen(false);
    setValue("");
    setError(null);
    sent.current = null;
  };

  const send = () => {
    const v = value.trim();
    if (!v || pending || sent.current === v) return;
    if (!valid(v)) {
      setError(hint ?? "Vigane väärtus.");
      return;
    }
    sent.current = v;
    start(async () => {
      try {
        const r = await create(v);
        if (r && !r.ok) {
          sent.current = null;
          setError(Object.values(r.errors ?? {})[0] ?? "Ei õnnestunud.");
        }
      } catch (e) {
        // the redirect to the new row
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) {
          close();
          throw e;
        }
        sent.current = null;
        setError("Ei õnnestunud. Kontrolli ühendust ja proovi uuesti.");
      }
    });
  };

  if (!open) return null;
  return (
    <div className={styles.newRow}>
      <div className="sg-field">
        <label htmlFor={id}>{label}</label>
        <input
          ref={ref}
          id={id}
          className={`sg-input ${error ? styles.invalid : ""}`}
          value={value}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete="off"
          spellCheck={false}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-h`}
          aria-busy={pending || undefined}
          onChange={(e) => {
            setValue(transform ? transform(e.target.value) : e.target.value);
            setError(null);
          }}
          onFocus={() => {
            leaving.current = false;
          }}
          onBlur={(e) => {
            // leaving for "Loobu" does not create
            if (leaving.current || (e.relatedTarget as HTMLElement | null)?.dataset.cancel !== undefined) return;
            send();
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              send();
            } else if (e.key === "Escape") close();
          }}
        />
        <span id={`${id}-h`} className={error ? styles.fieldError : styles.hint} role={error ? "alert" : undefined}>
          {pending ? "Loon…" : (error ?? hint)}
        </span>
      </div>
      <button type="button" className="sg-btn sg-btn--ghost" data-cancel="" onPointerDown={() => (leaving.current = true)} onClick={close} style={{ marginTop: 26 }}>
        Loobu
      </button>
    </div>
  );
}
