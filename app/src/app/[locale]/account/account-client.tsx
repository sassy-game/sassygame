"use client";

import { useActionState, useState } from "react";
import type { Dict } from "@/i18n/dict";
import styles from "./account.module.css";
import type { DeleteState } from "./state";

type T = Dict["account"]["profile"];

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
      <summary className="sg-btn sg-btn--ghost">{t.deleteStart}</summary>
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
