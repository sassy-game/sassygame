"use client";

import { useActionState, useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice } from "@/lib/money";
import styles from "../checkout.module.css";
import { NowTick } from "../now-tick";
import type { CheckoutState } from "./state";

type T = Dict["store"]["checkout"];

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** The errors that are about the code itself (the field is marked invalid). */
const CODE_ERRORS: ReadonlySet<string> = new Set(["unknown", "inactive", "notStarted", "expired", "usedUp", "held"]);

/** The code field, the totals and the pay button. One form: "Apply" and "Pay" are its two submit buttons (intent check / pay). */
export function CheckoutForm({
  action,
  initial,
  locale,
  t,
}: {
  action: (prev: CheckoutState, formData: FormData) => Promise<CheckoutState>;
  initial: CheckoutState;
  locale: Locale;
  t: T;
}) {
  const [state, formAction, pending] = useActionState(action, initial);
  const [code, setCode] = useState(initial.code);
  const [intent, setIntent] = useState<"check" | "pay">("check");
  const [now, setNow] = useState(false);
  const total = formatPrice(state.totalCents, locale);

  return (
    <form action={formAction}>
      <div className="sg-field">
        <label htmlFor="code">{t.code}</label>
        <div className={styles.codeRow}>
          <input
            id="code"
            name="code"
            className="sg-input"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            maxLength={40}
            aria-describedby="code-status"
            aria-invalid={state.error && CODE_ERRORS.has(state.error) ? true : undefined}
          />
          <button className="sg-btn sg-btn--ghost" name="intent" value="check" disabled={pending} onClick={() => setIntent("check")}>
            {t.apply}
          </button>
        </div>
        <p id="code-status" className={styles.applied} aria-live="polite">
          {state.applied ? fill(t.applied, { code: state.applied }) : ""}
        </p>
      </div>

      <dl className={styles.summary}>
        <div className={styles.row}>
          <dt>{t.price}</dt>
          <dd>{formatPrice(state.priceCents, locale)}</dd>
        </div>
        {state.discountCents > 0 && (
          <div className={styles.row}>
            <dt>{t.discount}</dt>
            <dd>−{formatPrice(state.discountCents, locale)}</dd>
          </div>
        )}
        <div className={`${styles.row} ${styles.total}`}>
          <dt>{t.total}</dt>
          <dd>{total}</dd>
        </div>
      </dl>

      {state.priceCents > 0 && (
        <NowTick checked={now} onChange={setNow} missing={state.error === "consent" && !now} text={t.nowOne} error={t.errors.consent} />
      )}
      {state.error && state.error !== "consent" && (
        <p className="sg-error" role="alert">
          {t.errors[state.error]}
        </p>
      )}
      <button className="sg-btn sg-btn--primary sg-btn--block" name="intent" value="pay" disabled={pending} onClick={() => setIntent("pay")}>
        {pending && intent === "pay" ? t.working : state.totalCents > 0 ? fill(t.pay, { amount: total }) : t.getFree}
      </button>
    </form>
  );
}
