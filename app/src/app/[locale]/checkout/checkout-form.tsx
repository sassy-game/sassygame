"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import { SiteIcon } from "@/components/site/icons";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice } from "@/lib/money";
import type { PaymentMethod } from "@/server/payments/provider";
import styles from "./checkout.module.css";
import { NowTick } from "./now-tick";
import { PayMethod } from "./pay-method";
import type { CheckoutState } from "./state";

type T = Dict["store"]["checkout"];

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

/** The errors that are not about what was typed in the code field. */
const OTHER_ERRORS: ReadonlySet<string> = new Set(["changed", "consent", "rate", "notAvailable", "provider", "server"]);

/**
 * The code field, the totals, bank link or card, the 14-day tick and the pay button, of a pack's checkout and of the
 * bundle's. One field takes a discount code or a gift card (the bundle: a gift card only); one of each can count at the
 * same time.
 */
export function CheckoutForm({
  action,
  initial,
  locale,
  t,
  methods,
  bundle = false,
}: {
  action: (prev: CheckoutState, formData: FormData) => Promise<CheckoutState>;
  initial: CheckoutState;
  locale: Locale;
  t: T;
  /** The ways of paying the store takes now. */
  methods: readonly PaymentMethod[];
  bundle?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [typed, setTyped] = useState(initial.typed);
  const [more, setMore] = useState(false);
  const [intent, setIntent] = useState<"change" | "pay">("change");
  const [now, setNow] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("bank");
  const [state, formAction, pending] = useActionState(async (prev: CheckoutState, formData: FormData) => {
    const next = await action(prev, formData);
    setTyped(next.typed);
    if (!next.typed) setMore(false);
    return next;
  }, initial);

  const money = (cents: number) => formatPrice(cents, locale);
  const { code, card, error } = state;
  const drop = (what: "dropCode" | "dropCard") => {
    if (!form.current) return;
    const data = new FormData(form.current);
    data.set("intent", what);
    setIntent("change");
    startTransition(() => formAction(data));
  };

  const none = !code && !card;
  // the other kind can be added while something is left to pay; the bundle takes no discount codes
  const canAdd = !none && state.toPayCents > 0 && (code ? !card : !bundle);
  const label = none ? (bundle ? t.giftCard : t.code) : code ? t.giftCard : t.codeOnly;
  const codeError = error && !OTHER_ERRORS.has(error) ? t.errors[error] : null;

  // onReset: React empties a form after its action ran, and a radio or a tick would then show another answer than the one that counts
  return (
    <form action={formAction} ref={form} onReset={(e) => e.preventDefault()}>
      <div aria-live="polite">
        {code && <Applied name="code" label={t.codeOnly} code={code} note={fill(t.applied, { code })} remove={t.remove} pending={pending} onRemove={() => drop("dropCode")} />}
        {card && (
          <Applied
            name="card"
            label={t.giftCard}
            code={card.code}
            note={card.leftCents > 0 ? fill(t.giftApplied, { left: money(card.leftCents) }) : t.giftAppliedAll}
            remove={t.remove}
            pending={pending}
            onRemove={() => drop("dropCard")}
          />
        )}
      </div>
      {none || (canAdd && (more || typed)) ? (
        <div className="sg-field">
          <label htmlFor="typed">{label}</label>
          <div className={styles.codeRow}>
            <input
              id="typed"
              name="typed"
              className="sg-input"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              maxLength={40}
              autoFocus={more}
              aria-describedby={codeError ? "code-error" : undefined}
              aria-invalid={codeError ? true : undefined}
            />
            <button className="sg-btn sg-btn--ghost" name="intent" value="check" disabled={pending} onClick={() => setIntent("change")}>
              {t.apply}
            </button>
          </div>
          {codeError && (
            <p id="code-error" className={`sg-error ${styles.codeError}`} role="alert">
              {codeError}
            </p>
          )}
        </div>
      ) : canAdd ? (
        <button type="button" className={`sg-btn sg-btn--text ${styles.addCode}`} onClick={() => setMore(true)}>
          {code ? t.addCard : t.addCode}
        </button>
      ) : null}

      {(!bundle || card) && (
        <dl className={styles.summary}>
          <Row label={t.price} value={money(state.priceCents)} />
          {state.discountCents > 0 && <Row label={t.discount} value={`−${money(state.discountCents)}`} />}
          {state.giftCardCents > 0 && <Row label={t.giftCard} value={`−${money(state.giftCardCents)}`} />}
          <Row label={t.total} value={money(state.toPayCents)} total />
        </dl>
      )}

      {state.toPayCents > 0 && <PayMethod methods={methods} value={method} onChange={setMethod} t={t} />}
      {state.priceCents > 0 && (
        <NowTick checked={now} onChange={setNow} missing={error === "consent" && !now} text={bundle ? t.nowAll : t.nowOne} error={t.errors.consent} />
      )}
      {error && error !== "consent" && !codeError && (
        <p className="sg-error" role="alert">
          {t.errors[error]}
        </p>
      )}
      <button className="sg-btn sg-btn--primary sg-btn--block" name="intent" value="pay" disabled={pending} onClick={() => setIntent("pay")}>
        {pending && intent === "pay" ? t.working : state.toPayCents > 0 ? fill(t.pay, { amount: money(state.toPayCents) }) : card ? t.payWithCard : t.getFree}
      </button>
    </form>
  );
}

/** A code that counts: what it is, what it does, and "Eemalda". The hidden field sends it along. */
function Applied({
  name,
  label,
  code,
  note,
  remove,
  pending,
  onRemove,
}: {
  name: "code" | "card";
  label: string;
  code: string;
  note: string;
  remove: string;
  pending: boolean;
  onRemove: () => void;
}) {
  return (
    <div className="sg-field">
      <span className={styles.label}>{label}</span>
      <div className={styles.codeRow}>
        <span className={`sg-input ${styles.applied}`}>{code}</span>
        <input type="hidden" name={name} value={code} />
        <button type="button" className="sg-btn sg-btn--ghost" disabled={pending} onClick={onRemove} aria-label={`${remove}: ${code}`}>
          {remove}
        </button>
      </div>
      <p className={styles.appliedNote}>
        <SiteIcon name="check" size={18} />
        {note}
      </p>
    </div>
  );
}

const Row = ({ label, value, total = false }: { label: string; value: string; total?: boolean }) => (
  <div className={total ? `${styles.row} ${styles.total}` : styles.row}>
    <dt>{label}</dt>
    <dd>{value}</dd>
  </div>
);
