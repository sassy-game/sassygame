"use client";

import { useActionState, useEffect, useRef } from "react";
import { GiftCardPicture } from "@/components/store/gift-card";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice, formatPriceShort } from "@/lib/money";
import { useGiftDraft } from "./draft";
import styles from "./gift-card.module.css";
import type { GiftState } from "./state";

type Store = Dict["store"];

/** Buying a gift card: the card as it will look, how much, who gets it, from whom, a few words, and when (canvas board 13). */
export function GiftForm({
  action,
  locale,
  amounts,
  days,
  limits,
  signedIn,
  t,
  c,
}: {
  action: (prev: GiftState, formData: FormData) => Promise<GiftState>;
  locale: Locale;
  amounts: number[];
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
    if (!state.fields.length) return;
    const wrong = form.current?.querySelector<HTMLElement>("[aria-invalid='true']");
    wrong?.focus();
  }, [state]);

  const wrong = (field: GiftState["fields"][number]) => state.fields.includes(field);
  const problem = (field: GiftState["fields"][number]) =>
    wrong(field) ? (
      <p id={`${field}-error`} className={`sg-error ${styles.problem}`}>
        {t.errors[field]}
      </p>
    ) : null;
  const about = (field: GiftState["fields"][number]) => ({ "aria-invalid": wrong(field) || undefined, "aria-describedby": wrong(field) ? `${field}-error` : undefined });

  return (
    <>
      <GiftCardPicture amount={formatPriceShort(amount, locale)} label={t.card} />
      <h1 className={styles.title}>{t.title}</h1>
      <p className="sg-muted">{t.lead}</p>

      <form action={formAction} ref={form} noValidate>
        <fieldset className={styles.amounts}>
          <legend className="sg-visually-hidden">{t.amount}</legend>
          {amounts.map((cents) => (
            <label key={cents} className={styles.amount}>
              <input type="radio" name="amount" value={cents} checked={cents === amount} onChange={() => change({ amount: cents })} />
              <span>{formatPriceShort(cents, locale)}</span>
            </label>
          ))}
        </fieldset>
        {problem("amount")}

        <div className="sg-field">
          <label htmlFor="gift-email">{t.email}</label>
          <input
            id="gift-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            className="sg-input"
            maxLength={254}
            placeholder={t.emailExample}
            value={draft.email}
            onChange={(e) => change({ email: e.target.value })}
            {...about("email")}
          />
          {problem("email")}
        </div>
        <div className="sg-field">
          <label htmlFor="gift-sender">{t.sender}</label>
          <input
            id="gift-sender"
            name="sender"
            autoComplete="given-name"
            className="sg-input"
            maxLength={limits.sender}
            placeholder={t.senderExample}
            value={draft.sender}
            onChange={(e) => change({ sender: e.target.value })}
            {...about("sender")}
          />
          {problem("sender")}
        </div>
        <div className="sg-field">
          <label htmlFor="gift-message">{t.message}</label>
          <textarea
            id="gift-message"
            name="message"
            className="sg-textarea"
            rows={3}
            maxLength={limits.message}
            value={draft.message}
            onChange={(e) => change({ message: e.target.value })}
            {...about("message")}
          />
          {problem("message")}
        </div>
        <div className="sg-field">
          <label htmlFor="gift-when">{t.when}</label>
          <select id="gift-when" className={`sg-select ${styles.select}`} value={draft.when} onChange={(e) => change({ when: e.target.value === "day" ? "day" : "now" })}>
            <option value="now">{t.whenNow}</option>
            <option value="day">{t.whenDay}</option>
          </select>
        </div>
        {draft.when === "day" && (
          <div className="sg-field">
            <label htmlFor="gift-day">{t.day}</label>
            <input
              id="gift-day"
              name="sendOn"
              type="date"
              className="sg-input"
              min={days.min}
              max={days.max}
              value={draft.sendOn || days.min}
              onChange={(e) => change({ sendOn: e.target.value })}
              {...about("sendOn")}
            />
            {problem("sendOn") ?? <p className={styles.hint}>{t.dayHint}</p>}
          </div>
        )}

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
