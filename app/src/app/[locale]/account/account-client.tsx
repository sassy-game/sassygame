"use client";

import { useActionState, useEffect, useState } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import styles from "./account.module.css";
import type { DeleteState } from "./state";

type T = Dict["account"]["profile"];

/**
 * The language as a segmented control that saves itself on change (the page then opens in that language). "Saved" shows
 * next to the heading for two seconds after.
 */
export function LanguageChoice({ value, saved, action, t }: { value: Locale; saved: boolean; action: (fd: FormData) => Promise<void>; t: Pick<T, "language" | "saved" | "languageHint"> }) {
  const [showSaved, setShowSaved] = useState(saved);
  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setShowSaved(false), 2000);
    return () => clearTimeout(timer);
  }, [saved]);
  return (
    <form action={action}>
      <fieldset className={styles.langSet}>
        <legend className={styles.kvHead}>
          {t.language}
          <span className={styles.saved} role="status">
            {showSaved ? t.saved : ""}
          </span>
        </legend>
        <div className={styles.seg}>
          {LOCALES.map((l) => (
            <label key={l} lang={l}>
              <input type="radio" name="locale" value={l} defaultChecked={l === value} onChange={(e) => e.currentTarget.form?.requestSubmit()} />
              <span>{LOCALE_NAMES[l]}</span>
            </label>
          ))}
        </div>
        <p className={styles.hint}>{t.languageHint}</p>
      </fieldset>
    </form>
  );
}

/** Signs out (POST /api/auth/logout, same origin) and goes home with a full load, so every part of the page forgets the session. */
export function SignOutButton({ t, home }: { t: Pick<T, "signOut" | "signingOut">; home: string }) {
  const [busy, setBusy] = useState(false);
  async function signOut() {
    setBusy(true);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    window.location.assign(home);
  }
  return (
    <button type="button" className="sg-btn sg-btn--ghost sg-btn--block" onClick={signOut} disabled={busy}>
      {busy ? t.signingOut : t.signOut}
    </button>
  );
}

/** Delete account: a closed panel first, then a box to tick and a button that says what it does. */
export function DeleteAccount({ action, t }: { action: (prev: DeleteState, formData: FormData) => Promise<DeleteState>; t: T }) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <details className={styles.danger}>
      <summary className={`sg-btn sg-btn--text ${styles.dangerStart}`}>{t.deleteStart}</summary>
      <form action={formAction} className={styles.dangerForm}>
        <p>{t.deleteConfirmLead}</p>
        <label className="sg-check">
          <input type="checkbox" name="confirm" value="yes" required />
          <span>{t.deleteCheck}</span>
        </label>
        {state.error && (
          <p className="sg-error" role="alert">
            {state.error === "check" ? t.deleteNeedsCheck : t.deleteError}
          </p>
        )}
        <button className={`sg-btn sg-btn--block ${styles.destroy}`} disabled={pending}>
          {t.deleteConfirm}
        </button>
      </form>
    </details>
  );
}
