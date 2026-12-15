"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { useConfirm } from "./confirm-dialog";
import { useAdminForm } from "./form-context";
import styles from "./admin.module.css";

// The fields of an AdminForm. Each shows its own message from the form's last answer ("slug", "title.et", …).

const LANG_NAME: Record<Locale, string> = { et: "eesti", en: "inglise", ru: "vene" };

export function FieldError({ name, id }: { name: string; id?: string }) {
  const { errors } = useAdminForm();
  const message = errors[name];
  return message ? (
    <span id={id} className={styles.fieldError}>
      {message}
    </span>
  ) : null;
}

/** Messages of every field under a prefix ("steps" → "steps.0.et", …), shown once. */
export function PrefixErrors({ prefix }: { prefix: string }) {
  const { errors } = useAdminForm();
  const messages = [...new Set(Object.entries(errors).filter(([k]) => k === prefix || k.startsWith(`${prefix}.`)).map(([, m]) => m))];
  return messages.length ? <span className={styles.fieldError}>{messages.join("\n")}</span> : null;
}

/** The form's own message ("_"), for forms that put it somewhere else too. */
export function FormError() {
  return <FieldError name="_" />;
}

type Common = { name: string; label: ReactNode; hint?: ReactNode; className?: string; autoFocusOnReset?: boolean };

export function TextInput({
  name,
  label,
  hint,
  className,
  defaultValue,
  type = "text",
  required,
  placeholder,
  inputMode,
  maxLength,
  prefix,
  autoComplete = "off",
  step,
  min,
  max,
  autoFocusOnReset,
  saveOnBlur,
}: Common & {
  /** In an autosave form, send this field only when the focus leaves it (a slug: every save would change an address). */
  saveOnBlur?: boolean;
  defaultValue?: string | number | null;
  type?: "text" | "email" | "date" | "month" | "number" | "search" | "url";
  required?: boolean;
  placeholder?: string;
  inputMode?: "numeric" | "decimal" | "text" | "email";
  maxLength?: number;
  prefix?: string;
  autoComplete?: string;
  step?: string;
  min?: string;
  max?: string;
}) {
  const id = useId();
  const { errors } = useAdminForm();
  const error = errors[name];
  const input = (
    <input
      id={id}
      name={name}
      type={type}
      className={`sg-input ${error ? styles.invalid : ""}`}
      defaultValue={defaultValue ?? ""}
      required={required}
      placeholder={placeholder}
      inputMode={inputMode}
      maxLength={maxLength}
      autoComplete={autoComplete}
      step={step}
      min={min}
      max={max}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined}
    />
  );
  return (
    <div className={`sg-field ${className ?? ""}`} data-autofocus={autoFocusOnReset || undefined} data-save={saveOnBlur ? "blur" : undefined}>
      <label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      {prefix ? (
        <span className={styles.prefixed}>
          <span>{prefix}</span>
          {input}
        </span>
      ) : (
        input
      )}
      {hint ? (
        <span id={`${id}-h`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      <FieldError name={name} id={`${id}-e`} />
    </div>
  );
}

export function TextArea({ name, label, hint, className, defaultValue, rows = 4, required, placeholder }: Common & { defaultValue?: string | null; rows?: number; required?: boolean; placeholder?: string }) {
  const id = useId();
  const { errors } = useAdminForm();
  const error = errors[name];
  return (
    <div className={`sg-field ${className ?? ""}`}>
      <label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        className={`sg-textarea ${error ? styles.invalid : ""}`}
        defaultValue={defaultValue ?? ""}
        placeholder={placeholder}
        aria-invalid={error ? true : undefined}
        aria-describedby={hint ? `${id}-h` : undefined}
      />
      {hint ? (
        <span id={`${id}-h`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      <FieldError name={name} />
    </div>
  );
}

export type Option = { value: string; label: string };

export function SelectInput({
  name,
  label,
  hint,
  className,
  defaultValue,
  options,
  required,
  value,
  onChange,
}: Common & { defaultValue?: string | null; options: Option[]; required?: boolean; value?: string; onChange?: (v: string) => void }) {
  const id = useId();
  const { errors } = useAdminForm();
  const error = errors[name];
  return (
    <div className={`sg-field ${className ?? ""}`}>
      <label htmlFor={id}>
        {label}
        {required ? " *" : ""}
      </label>
      <select
        id={id}
        name={name}
        className={`sg-select ${error ? styles.invalid : ""}`}
        {...(value !== undefined ? { value } : { defaultValue: defaultValue ?? "" })}
        onChange={onChange ? (e) => onChange(e.target.value) : undefined}
        aria-invalid={error ? true : undefined}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
      <FieldError name={name} />
    </div>
  );
}

export function CheckInput({ name, label, hint, className, defaultChecked }: Common & { defaultChecked?: boolean }) {
  return (
    <div className={`sg-field ${className ?? ""}`}>
      <label className="sg-check">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} />
        <span>{label}</span>
      </label>
      {hint ? <span className={styles.hint}>{hint}</span> : null}
      <FieldError name={name} />
    </div>
  );
}

/** Checkboxes sending `name[]` once per ticked value (related packs). */
export function MultiCheck({ name, label, hint, options, defaultValues }: Common & { options: Option[]; defaultValues: string[] }) {
  const on = new Set(defaultValues);
  return (
    <fieldset className={styles.fieldset}>
      <legend>{label}</legend>
      <div className={styles.checks}>
        {options.map((o) => (
          <label key={o.value} className="sg-check">
            <input type="checkbox" name={`${name}[]`} value={o.value} defaultChecked={on.has(o.value)} />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
      {hint ? <p className={styles.hint}>{hint}</p> : null}
      <FieldError name={name} />
    </fieldset>
  );
}

/**
 * A translatable text: one input per language, one shown at a time (tabs; the form's language switch moves them all).
 * A dot on a tab: that language has text. Estonian is the one that may be required. `arrayName`: the inputs are named
 * `${name}.${lang}[]` (repeated rows, e.g. scenario steps).
 */
export function I18nInput({
  name,
  label,
  hint,
  className,
  defaultValue,
  required = false,
  multiline = false,
  rows = 3,
  maxLength,
  arrayName = false,
  autoFocusOnReset,
  placeholder,
  autoFocus = false,
  tools,
}: Common & {
  /** Focus the Estonian field when the page opens (a new draft's title). */
  autoFocus?: boolean;
  /** Buttons between the label and the field (the article's text tools). */
  tools?: ReactNode;
  defaultValue?: I18n | null;
  required?: boolean;
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  arrayName?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const { errors, lang: formLang, langVersion } = useAdminForm();
  const [own, setOwn] = useState<{ lang: Locale; version: number } | null>(null);
  // the field's own tab wins until the form's switch is used again
  const shown: Locale = own && own.version === langVersion ? own.lang : formLang;
  const [filled, setFilled] = useState<Record<Locale, boolean>>(() => ({
    et: !!defaultValue?.et?.trim(),
    en: !!defaultValue?.en?.trim(),
    ru: !!defaultValue?.ru?.trim(),
  }));
  const errorOf = (l: Locale) => (arrayName ? undefined : errors[`${name}.${l}`]);
  const ownError = errors[name];

  return (
    <div className={`sg-field ${className ?? ""}`} data-autofocus={autoFocusOnReset || undefined}>
      <div className={styles.labelRow}>
        <label htmlFor={`${id}-${shown}`}>
          {label}
          {required ? " *" : ""}
        </label>
        <span className={styles.tabs} role="tablist" aria-label={`${typeof label === "string" ? label : "Tekst"}: keel`}>
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="tab"
              className={styles.tab}
              aria-selected={shown === l}
              aria-controls={`${id}-${l}`}
              data-filled={filled[l] || undefined}
              data-error={errorOf(l) ? "" : undefined}
              title={`${LANG_NAME[l]} keel${filled[l] ? "" : " (tühi)"}`}
              onClick={() => setOwn({ lang: l, version: langVersion })}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </span>
      </div>
      {tools}
      {LOCALES.map((l) => {
        const props = {
          id: `${id}-${l}`,
          name: arrayName ? `${name}.${l}[]` : `${name}.${l}`,
          defaultValue: defaultValue?.[l] ?? "",
          hidden: shown !== l,
          lang: l,
          maxLength,
          placeholder: l === "et" ? placeholder : undefined,
          autoFocus: autoFocus && l === "et",
          "aria-invalid": errorOf(l) ? true : undefined,
          "aria-label": `${typeof label === "string" ? label : "Tekst"} (${LANG_NAME[l]})`,
          onInput: (e: React.FormEvent<HTMLInputElement | HTMLTextAreaElement>) => {
            const has = !!e.currentTarget.value.trim();
            if (has !== filled[l]) setFilled((f) => ({ ...f, [l]: has }));
          },
        };
        return multiline ? (
          <textarea key={l} {...props} rows={rows} className={`sg-textarea ${errorOf(l) ? styles.invalid : ""}`} />
        ) : (
          <input key={l} {...props} type="text" autoComplete="off" className={`sg-input ${errorOf(l) ? styles.invalid : ""}`} />
        );
      })}
      {hint ? <span className={styles.hint}>{hint}</span> : null}
      {LOCALES.map((l) =>
        errorOf(l) ? (
          <span key={l} className={styles.fieldError}>
            {l.toUpperCase()}: {errorOf(l)}
          </span>
        ) : null,
      )}
      {ownError ? <span className={styles.fieldError}>{ownError}</span> : null}
    </div>
  );
}

/** The pack's own accent colour, or none (the world's colour is used). */
export function AccentInput({ defaultValue }: { defaultValue: string | null }) {
  const id = useId();
  const [own, setOwn] = useState(!!defaultValue);
  return (
    <div className="sg-field">
      <label htmlFor={id}>Aktsentvärv</label>
      <span className={styles.row}>
        <input
          id={id}
          type="color"
          name="accent"
          defaultValue={defaultValue ?? "#c8102e"}
          disabled={!own}
          style={{ width: 44, height: 34, padding: 2, border: "1px solid var(--line)", borderRadius: 8, background: "var(--surface)" }}
        />
        <label className="sg-check">
          <input type="checkbox" name="ownAccent" checked={own} onChange={(e) => setOwn(e.target.checked)} />
          <span>Oma värv</span>
        </label>
      </span>
      <span className={styles.hint}>Ilma oma värvita kasutab pakk oma maailma värvi.</span>
      <FieldError name="accent" />
    </div>
  );
}

/**
 * A field that changes something outside the record when saved (a published pack's price or address): shown read-only
 * with a button; the button asks first, then the field opens and saves when the focus leaves it.
 */
export function LockedField({
  name,
  label,
  defaultValue,
  prefix,
  hint,
  inputMode,
  unlockLabel,
  question,
  questionBody,
}: {
  name: string;
  label: ReactNode;
  defaultValue: string;
  prefix?: string;
  hint?: ReactNode;
  inputMode?: "decimal" | "text";
  unlockLabel: string;
  /** Asked before the field opens (the dialog's title), and why (its text). */
  question: string;
  questionBody?: ReactNode;
}) {
  const id = useId();
  const { errors } = useAdminForm();
  const error = errors[name];
  const [locked, setLocked] = useState(true);
  const [ask, dialog] = useConfirm();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (locked) return;
    ref.current?.focus();
    ref.current?.select();
  }, [locked]);
  const input = (
    <input
      id={id}
      name={name}
      type="text"
      className={`sg-input ${error ? styles.invalid : ""}`}
      defaultValue={defaultValue}
      readOnly={locked}
      data-locked={locked || undefined}
      inputMode={inputMode}
      autoComplete="off"
      aria-invalid={error ? true : undefined}
      aria-describedby={hint ? `${id}-h` : undefined}
      ref={ref}
    />
  );
  return (
    <div className="sg-field" data-save="blur">
      <label htmlFor={id}>{label}</label>
      <span className={styles.lockedRow}>
        {prefix ? (
          <span className={styles.prefixed}>
            <span>{prefix}</span>
            {input}
          </span>
        ) : (
          input
        )}
        {locked ? (
          <button
            type="button"
            className="sg-btn sg-btn--ghost sg-btn--sm"
            onClick={async () => {
              if ((await ask({ title: question, body: questionBody, confirmLabel: unlockLabel })).yes) setLocked(false);
            }}
          >
            {unlockLabel}
          </button>
        ) : null}
        {dialog}
      </span>
      {hint ? (
        <span id={`${id}-h`} className={styles.hint}>
          {hint}
        </span>
      ) : null}
      <FieldError name={name} />
    </div>
  );
}

/** Five buttons in a row for a 1–5 value (intensity), with the chosen one's words under them. */
export function ScaleInput({ name, label, defaultValue, words }: { name: string; label: string; defaultValue: number; words: readonly string[] }) {
  const [value, setValue] = useState(defaultValue);
  return (
    <fieldset className={`sg-field ${styles.scale}`}>
      <legend>{label}</legend>
      <span className={styles.seg}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n}>
            <input type="radio" name={name} value={n} defaultChecked={n === defaultValue} onChange={() => setValue(n)} />
            <span>{n}</span>
          </label>
        ))}
      </span>
      <span className={styles.hint}>{words[value]}</span>
      <FieldError name={name} />
    </fieldset>
  );
}
