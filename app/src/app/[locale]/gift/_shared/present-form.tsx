"use client";

import { useActionState, useEffect, useRef } from "react";
import { Segment } from "@/components/site/segment";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice } from "@/lib/money";
import type { PaymentMethod } from "@/server/payments/provider";
import { PayMethod } from "../../checkout/pay-method";
import { useGiftDraft } from "../../gift-card/draft";
import { GiftWords } from "../../gift-card/gift-words";
import type { PresentState } from "./state";

/** Giving a game (canvas page b9): how they get it, who, from whom, a few words and when; then paying. */
export function PresentForm({
  action,
  locale,
  priceCents,
  methods,
  mailHint,
  days,
  limits,
  t,
}: {
  action: (prev: PresentState, formData: FormData) => Promise<PresentState>;
  locale: Locale;
  priceCents: number;
  /** The ways of paying the store takes now. */
  methods: readonly PaymentMethod[];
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

  // onReset: React empties a form after its action ran, and a radio or a tick would then show another answer than the one that counts
  return (
    <form action={formAction} ref={form} onReset={(e) => e.preventDefault()} noValidate>
      <input type="hidden" name="price" value={state.priceCents} />
      <Segment
        name="how"
        legend={p.how}
        options={[
          { value: "mail", label: p.byMail, icon: "mail" },
          { value: "link", label: p.byLink, icon: "link" },
        ]}
        value={draft.how}
        onChange={(how) => change({ how })}
        hint={byLink ? p.linkHint : null}
      />

      <GiftWords draft={draft} change={change} wrong={state.fields} days={days} limits={limits} t={t.gift} byLink={byLink} emailHint={mailHint} />
      <PayMethod methods={methods} value={draft.method} onChange={(method) => change({ method })} t={t.checkout} />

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
