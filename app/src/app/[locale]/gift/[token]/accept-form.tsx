"use client";

import { useActionState, useEffect, useRef } from "react";
import styles from "../_shared/present.module.css";

/**
 * The button that opens the present. A button and not the link itself, because mail programs open links to check them.
 * `auto`: they pressed it before signing in, so it goes on by itself now.
 */
export function AcceptForm({ action, auto, t }: { action: () => Promise<{ error: boolean }>; auto: boolean; t: { accept: string; working: string; error: string } }) {
  const [state, formAction, pending] = useActionState(action, { error: false });
  const form = useRef<HTMLFormElement>(null);
  const sent = useRef(false);

  useEffect(() => {
    if (!auto || sent.current) return;
    sent.current = true;
    form.current?.requestSubmit();
  }, [auto]);

  return (
    <form ref={form} action={formAction} className={styles.accept}>
      {state.error && (
        <p className="sg-error" role="alert">
          {t.error}
        </p>
      )}
      <button className="sg-btn sg-btn--primary sg-btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? t.working : t.accept}
      </button>
    </form>
  );
}
