"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Mark } from "@/components/brand/logo";
import styles from "./age-gate.module.css";

type Texts = { title: string; text: string; confirm: string; leave: string };

/**
 * Blocks the site until the visitor confirms being 18+. The choice is kept in the `sg_age` cookie for a year
 * (src/server/session.ts AGE_COOKIE); a signed-in account that confirmed at sign-in never sees it.
 */
export function AgeGate({ t }: { t: Texts }) {
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    button.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  function confirm() {
    document.cookie = `sg_age=1; path=/; max-age=${365 * 86_400}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    document.body.style.overflow = "";
    router.refresh();
  }

  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="age-title">
      <div className={styles.box}>
        <Mark size={56} />
        <h2 id="age-title">{t.title}</h2>
        <p className="sg-muted">{t.text}</p>
        <div className={styles.actions}>
          <button ref={button} type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={confirm}>
            {t.confirm}
          </button>
          <a className="sg-btn sg-btn--ghost sg-btn--block" href="https://www.google.com" rel="noreferrer">
            {t.leave}
          </a>
        </div>
      </div>
    </div>
  );
}
