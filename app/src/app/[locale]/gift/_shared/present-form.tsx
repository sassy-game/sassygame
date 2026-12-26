"use client";

import { useActionState, useEffect, useRef } from "react";
import { SiteIcon } from "@/components/site/icons";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice } from "@/lib/money";
import { useGiftDraft } from "../../gift-card/draft";
import { GiftWords } from "../../gift-card/gift-words";
import styles from "./present.module.css";
import type { PresentState } from "./state";

/** Giving a game (canvas page b9): how they get it, who, from whom, a few words and when; then paying. */
export function PresentForm({
  action,
  locale,
  priceCents,
  mailHint,
  days,
  limits,
  t,
}: {
  action: (prev: PresentState, formData: FormData) => Promise<PresentState>;
  locale: Locale;
  priceCents: number;
  /** What the letter's subject gives away, and what it does not. */
  mailHint: string;
  days: { min: string; max: string };
  limits: { sender: number; message: number };
  t: Dict["store"];
}) {
  const [draft, change] = useGiftDraft();
  const [state, formAction, pending] = useActionState(action, { fields: [], error: null, priceCents });
  const form = useRef<HTMLFormElement>(null);
  const p = t.present;
  const byLink = draft.how === "link";

  useEffect(() => {
    if (state.fields.length) form.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
  }, [state]);

  return (
    <form action={formAction} ref={form} noValidate>
      <input type="hidden" name="price" value={state.priceCents} />
      <fieldset className={styles.how}>
        <legend>{p.how}</legend>
        <div className={styles.seg}>
          <label>
            <input type="radio" name="how" value="mail" checked={!byLink} onChange={() => change({ how: "mail" })} />
            <span>
              <SiteIcon name="mail" size={18} />
              {p.byMail}
            </span>
          </label>
          <label>
            <input type="radio" name="how" value="link" checked={byLink} onChange={() => change({ how: "link" })} />
            <span>
              <SiteIcon name="link" size={18} />
              {p.byLink}
            </span>
          </label>
        </div>
        {byLink ? <p className={styles.hint}>{p.linkHint}</p> : null}
      </fieldset>

      <GiftWords draft={draft} change={change} wrong={state.fields} days={days} limits={limits} t={t.gift} byLink={byLink} emailHint={mailHint} />

      {state.error && (
        <p className="sg-error" role="alert">
          {state.error === "gone" ? p.gone : t.checkout.errors[state.error]}
        </p>
      )}
      <button className="sg-btn sg-btn--primary sg-btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? t.checkout.working : t.gift.pay.replace("{amount}", formatPrice(state.priceCents, locale))}
      </button>
    </form>
  );
}
