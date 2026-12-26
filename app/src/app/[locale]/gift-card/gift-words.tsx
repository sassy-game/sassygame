"use client";

import type { GiftField } from "@/domain/gift-cards";
import type { Dict } from "@/i18n/dict";
import type { GiftDraft } from "./draft";
import styles from "./gift-card.module.css";

type Field = Exclude<GiftField, "amount">;

/**
 * What a gift card and a present ask alike: who gets it, from whom, a few words and when. `byLink`: the buyer passes the
 * link on, so there is no letter to address and no day to choose.
 */
export function GiftWords({
  draft,
  change,
  wrong,
  days,
  limits,
  t,
  byLink = false,
  emailHint,
}: {
  draft: GiftDraft;
  change: (part: Partial<GiftDraft>) => void;
  wrong: readonly GiftField[];
  /** The first and the last day the letter can wait for. */
  days: { min: string; max: string };
  limits: { sender: number; message: number };
  t: Dict["store"]["gift"];
  byLink?: boolean;
  emailHint?: string;
}) {
  const problem = (field: Field) =>
    wrong.includes(field) ? (
      <p id={`${field}-error`} className={`sg-error ${styles.problem}`}>
        {t.errors[field]}
      </p>
    ) : null;
  const about = (field: Field, hint?: string) => ({ "aria-invalid": wrong.includes(field) || undefined, "aria-describedby": wrong.includes(field) ? `${field}-error` : hint });

  return (
    <>
      {byLink ? null : (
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
            {...about("email", emailHint ? "gift-email-hint" : undefined)}
          />
          {problem("email") ??
            (emailHint ? (
              <p id="gift-email-hint" className={styles.hint}>
                {emailHint}
              </p>
            ) : null)}
        </div>
      )}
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
      {byLink ? null : (
        <div className="sg-field">
          <label htmlFor="gift-when">{t.when}</label>
          <select id="gift-when" className={`sg-select ${styles.select}`} value={draft.when} onChange={(e) => change({ when: e.target.value === "day" ? "day" : "now" })}>
            <option value="now">{t.whenNow}</option>
            <option value="day">{t.whenDay}</option>
          </select>
        </div>
      )}
      {!byLink && draft.when === "day" && (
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
    </>
  );
}
