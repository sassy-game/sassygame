"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef } from "react";
import { EmojiText } from "@/components/content/emoji-text";
import type { WithdrawField } from "@/domain/withdrawals";
import type { Dict } from "@/i18n/dict";
import { WITHDRAW_START, type WithdrawState, type WithdrawTyped } from "./state";
import styles from "./withdraw.module.css";

export type PurchaseChoice = { reference: string; title: string; bought: string; right: string; open: boolean };

/**
 * "Taganen lepingust": the statement and, once it has come, what it said. A signed-in buyer picks the purchase from their
 * own; anyone else, and "another purchase", writes its number. Works without JavaScript too.
 */
export function WithdrawForm({
  action,
  purchases,
  start,
  example,
  limits,
  store,
  t,
}: {
  action: (prev: WithdrawState, formData: FormData) => Promise<WithdrawState>;
  purchases: PurchaseChoice[];
  start: WithdrawTyped;
  /** What an order number looks like. */
  example: string;
  limits: { name: number; contract: number };
  store: string;
  t: Dict["withdraw"];
}) {
  const [state, formAction, pending] = useActionState(action, WITHDRAW_START);
  const form = useRef<HTMLFormElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const typed = state.typed ?? start;

  useEffect(() => {
    if (state.done) {
      window.scrollTo(0, 0);
      title.current?.focus({ preventScroll: true });
    } else if (state.fields.length) form.current?.querySelector<HTMLElement>("[data-wrong] input, [aria-invalid='true']")?.focus();
  }, [state]);

  if (state.done) {
    const { email, confirmed, rows, next } = state.done;
    return (
      <>
        <h1 ref={title} tabIndex={-1} className={styles.done}>
          {t.done.title}
        </h1>
        <p className={`sg-lead ${styles.long}`}>{(confirmed ? t.done.sent : t.done.later).replace("{email}", () => email)}</p>
        <dl className={styles.rows}>
          {rows.map((r) => (
            <div key={r.label}>
              <dt>{r.label}</dt>
              <dd>{r.value}</dd>
            </div>
          ))}
        </dl>
        <p className={styles.fine}>{next}</p>
        <Link href={store} className={`sg-btn sg-btn--ghost sg-btn--block ${styles.back}`}>
          {t.done.shop}
        </Link>
      </>
    );
  }

  const list = purchases.length > 0;
  const wrong = (field: WithdrawField) => state.fields.includes(field);
  // with a list, "which purchase" is wrong when nothing was picked, and the number when "another purchase" was
  const noPick = list && wrong("contract") && typed.pick !== "other";
  const problem = (field: WithdrawField, text: string) => (
    <p id={`${field}-error`} className={`sg-error ${styles.hint}`}>
      {text}
    </p>
  );
  const about = (field: WithdrawField, hint?: string) => ({ "aria-invalid": wrong(field) || undefined, "aria-describedby": wrong(field) ? `${field}-error` : hint });

  return (
    <>
      <h1>{t.title}</h1>
      <p className="sg-lead">{t.lead}</p>

      {list ? null : (
        <>
          <ul className={styles.rights}>
            <li>
              <b>{t.rights.gift}</b>
              <span>{t.rights.giftText}</span>
            </li>
            <li>
              <b>{t.rights.pack}</b>
              <span>{t.rights.packText}</span>
            </li>
          </ul>
          <p className={styles.unsure}>{t.rights.unsure}</p>
        </>
      )}

      <form action={formAction} ref={form} noValidate className={styles.form} data-list={list || undefined}>
        {list ? (
          <fieldset className={styles.which} data-wrong={noPick || undefined} aria-describedby={noPick ? "pick-error" : undefined}>
            <legend>{t.which}</legend>
            <div className={styles.options}>
              {purchases.map((p) => (
                <label key={p.reference} className={styles.option}>
                  <input type="radio" name="pick" value={p.reference} defaultChecked={typed.pick === p.reference} />
                  <span className={styles.radio} aria-hidden="true" />
                  <span className={styles.optionText}>
                    <b>
                      <EmojiText text={p.title} />
                    </b>
                    <small>{p.bought}</small>
                    <small data-open={p.open || undefined}>{p.right}</small>
                  </span>
                </label>
              ))}
              <label className={styles.option}>
                <input type="radio" name="pick" value="other" defaultChecked={typed.pick === "other"} />
                <span className={styles.radio} aria-hidden="true" />
                <span className={styles.optionText}>
                  <b>{t.other}</b>
                  <small>{t.otherHint}</small>
                </span>
              </label>
            </div>
            {noPick ? (
              <p id="pick-error" className={`sg-error ${styles.hint}`}>
                {t.errors.which}
              </p>
            ) : null}
          </fieldset>
        ) : null}

        <div className="sg-field">
          <label htmlFor="withdraw-name">{t.name}</label>
          <input id="withdraw-name" name="name" autoComplete="name" className="sg-input" maxLength={limits.name} defaultValue={typed.name} {...about("name")} />
          {wrong("name") ? problem("name", t.errors.name) : null}
        </div>
        <div className={`sg-field ${styles.number}`}>
          <label htmlFor="withdraw-order">{t.order}</label>
          <input
            id="withdraw-order"
            name="contract"
            autoComplete="off"
            className="sg-input"
            maxLength={limits.contract}
            placeholder={example}
            defaultValue={typed.contract}
            {...about("contract", "contract-hint")}
          />
          {wrong("contract") ? (
            problem("contract", t.errors.contract)
          ) : (
            <p id="contract-hint" className={styles.hint}>
              {t.orderHint}
            </p>
          )}
        </div>
        <div className="sg-field">
          <label htmlFor="withdraw-email">{t.email}</label>
          <input
            id="withdraw-email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            className="sg-input"
            maxLength={254}
            defaultValue={typed.email}
            {...about("email", "email-hint")}
          />
          {wrong("email") ? (
            problem("email", t.errors.email)
          ) : (
            <p id="email-hint" className={styles.hint}>
              {t.emailHint}
            </p>
          )}
        </div>

        {state.error ? (
          <p className="sg-error" role="alert">
            {t.errors[state.error]}
          </p>
        ) : null}
        <button className="sg-btn sg-btn--primary sg-btn--block" disabled={pending} aria-busy={pending || undefined}>
          {pending ? t.working : t.confirm}
        </button>
      </form>
      <p className={styles.fine}>{t.fine}</p>
    </>
  );
}
