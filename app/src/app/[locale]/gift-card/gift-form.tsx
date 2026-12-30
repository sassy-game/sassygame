"use client";

import { useActionState, useEffect, useRef } from "react";
import { GiftCardPicture } from "@/components/store/gift-card";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice, formatPriceShort } from "@/lib/money";
import type { PaymentMethod } from "@/server/payments/provider";
import { PayMethod } from "../checkout/pay-method";
import { useGiftDraft } from "./draft";
import styles from "./gift-card.module.css";
import { GiftWords } from "./gift-words";
import type { GiftState } from "./state";

type Store = Dict["store"];

/** Buying a gift card: the card as it will look, how much, who gets it, from whom, a few words, and when (canvas board 13). */
export function GiftForm({
  action,
  locale,
  amounts,
  methods,
  days,
  limits,
  signedIn,
  t,
  c,
}: {
  action: (prev: GiftState, formData: FormData) => Promise<GiftState>;
  locale: Locale;
  amounts: number[];
  /** The ways of paying the store takes now. */
  methods: readonly PaymentMethod[];
  /** The first and the last day the letter can wait for. */
  days: { min: string; max: string };
  limits: { sender: number; message: number };
  signedIn: boolean;
  t: Store["gift"];
  c: Store["checkout"];
}) {
  const [draft, change] = useGiftDraft();
  const [state, formAction, pending] = useActionState(action, { fields: [], error: null });
  const form = useRef<HTMLFormElement>(null);
  // the middle amount until another is chosen (or when the chosen one is not sold any more)
  const amount = amounts.includes(draft.amount) ? draft.amount : amounts[Math.floor(amounts.length / 2)];

  useEffect(() => {
    if (state.fields.length) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state]);

  return (
    <>
      <GiftCardPicture amount={formatPriceShort(amount, locale)} label={t.card} />
      <h1 className={styles.title}>{t.title}</h1>
      <p className="sg-muted">{t.lead}</p>

      {/* onReset: React empties a form after its action ran, and a radio or a tick would then show another answer than the one that counts */}
      <form action={formAction} ref={form} onReset={(e) => e.preventDefault()} noValidate>
        <fieldset className={styles.amounts}>
          <legend className="sg-visually-hidden">{t.amount}</legend>
          {amounts.map((cents) => (
            <label key={cents} className={styles.amount}>
              <input type="radio" name="amount" value={cents} checked={cents === amount} onChange={() => change({ amount: cents })} />
              <span>{formatPriceShort(cents, locale)}</span>
            </label>
          ))}
        </fieldset>
        {state.fields.includes("amount") ? <p className={`sg-error ${styles.problem}`}>{t.errors.amount}</p> : null}

        <GiftWords draft={draft} change={change} wrong={state.fields} days={days} limits={limits} t={t} />
        <PayMethod methods={methods} value={draft.method} onChange={(method) => change({ method })} t={c} />

        {state.error && (
          <p className="sg-error" role="alert">
            {state.error === "off" ? t.off : c.errors[state.error]}
          </p>
        )}
        <button className="sg-btn sg-btn--primary sg-btn--block" disabled={pending} aria-busy={pending || undefined}>
          {pending ? c.working : t.pay.replace("{amount}", formatPrice(amount, locale))}
        </button>
      </form>
      <p className={styles.fine}>
        {t.fine}
        {signedIn ? null : ` ${t.signIn}`}
      </p>
    </>
  );
}
