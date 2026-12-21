"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import styles from "./login.module.css";

type T = Dict["account"]["login"];
type ErrorKey = keyof T["errors"];

const fill = (s: string, v: Record<string, string>) => s.replace(/\{(\w+)\}/g, (_, k: string) => v[k] ?? "");

export function LoginForm({ locale, next, t, termsHref, linkError }: { locale: Locale; next: string; t: T; termsHref: string; linkError: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<"email" | "code">("email");
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [offers, setOffers] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(linkError ? "link" : null);
  const [devCode, setDevCode] = useState<string | null>(null);

  async function post(url: string, body: unknown) {
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    return (await res.json().catch(() => ({ error: "server" }))) as { ok?: boolean; error?: ErrorKey; devCode?: string; next?: string };
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!consent) return setError("consent");
    setBusy(true);
    setError(null);
    const r = await post("/api/auth/start", { email, locale, consent: true, offers, next });
    setBusy(false);
    if (!r.ok) return setError(r.error && r.error in t.errors ? r.error : "server");
    setDevCode(r.devCode ?? null);
    setStep("code");
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const r = await post("/api/auth/code", { email, code, locale, next });
    if (!r.ok) {
      setBusy(false);
      return setError(r.error && r.error in t.errors ? r.error : "server");
    }
    router.replace(r.next ?? next);
    router.refresh();
  }

  if (step === "code") {
    return (
      <form onSubmit={verify} style={{ marginTop: "2rem" }}>
        <h2>{t.sentTitle}</h2>
        <p className="sg-muted">{fill(t.sentLead, { email })}</p>
        {devCode && <p className="sg-note">{fill(t.devCode, { code: devCode })}</p>}
        <div className="sg-field">
          <label htmlFor="code">{t.code}</label>
          <input
            id="code"
            className="sg-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9 ]{6,7}"
            maxLength={7}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            style={{ fontSize: "var(--t-xl)", letterSpacing: "0.3em" }}
            required
            autoFocus
          />
        </div>
        {error && <p className="sg-error" role="alert">{t.errors[error]}</p>}
        <button className="sg-btn sg-btn--primary sg-btn--block" disabled={busy}>
          {busy ? t.verifying : t.verify}
        </button>
        <p style={{ marginTop: "1rem" }}>
          <button
            type="button"
            className="sg-btn sg-btn--ghost sg-btn--block"
            onClick={() => {
              setStep("email");
              setCode("");
              setError(null);
            }}
          >
            {t.otherEmail}
          </button>
        </p>
      </form>
    );
  }

  const [before, after] = t.consent.split("{terms}");
  return (
    <form onSubmit={send} className={styles.form}>
      <div className="sg-field">
        <label htmlFor="email">{t.email}</label>
        <input
          id="email"
          className="sg-input"
          type="email"
          inputMode="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </div>
      <label className={styles.agree}>
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span className={styles.box} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>
          {before}
          <Link href={termsHref} target="_blank">
            {t.termsLink}
          </Link>
          {after}
        </span>
      </label>
      <label className={styles.agree}>
        <input type="checkbox" checked={offers} onChange={(e) => setOffers(e.target.checked)} />
        <span className={styles.box} aria-hidden="true">
          <svg viewBox="0 0 24 24" width="16" height="16">
            <path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
        <span>
          {t.offers}
          <small className={styles.optional}>{t.offersHint}</small>
        </span>
      </label>
      {error && <p className="sg-error" role="alert">{t.errors[error]}</p>}
      <button className="sg-btn sg-btn--primary sg-btn--lg sg-btn--block" disabled={busy}>
        {busy ? t.sending : t.send}
      </button>
      <p className={styles.newHere}>{t.newHere}</p>
    </form>
  );
}
