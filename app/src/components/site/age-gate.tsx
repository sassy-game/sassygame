"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Mark } from "@/components/brand/logo";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import styles from "./age-gate.module.css";

type Texts = { title: string; text: string; confirm: string; leave: string };

/**
 * Blocks the site until the visitor confirms being 18+. The choice is kept in the `sg_age` cookie for a year
 * (src/server/session.ts AGE_COOKIE); a signed-in account that confirmed at sign-in never sees it.
 * Direction F: a full screen with one photo, the flame, and the question under the thumb.
 */
export function AgeGate({ t, photo }: { t: Texts; /** The owner's choice (admin, Pildid). */ photo: PhotoSource }) {
  const router = useRouter();
  const button = useRef<HTMLButtonElement>(null);
  // stopping the offers from a letter and withdrawing from a purchase show nothing for adults only, and nothing may
  // stand in their way
  const free = /^\/[a-z]{2}\/(offers|withdraw)$/.test(usePathname());

  useEffect(() => {
    if (free) return;
    button.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, [free]);

  function confirm() {
    document.cookie = `sg_age=1; path=/; max-age=${365 * 86_400}; samesite=lax${location.protocol === "https:" ? "; secure" : ""}`;
    document.body.style.overflow = "";
    // the question showed the flame already: no flame intro on top of it in this visit (flame-intro.tsx)
    try {
      sessionStorage.setItem("sg-intro", "1");
    } catch {}
    router.refresh();
  }

  if (free) return null;
  return (
    <div className={styles.backdrop} role="dialog" aria-modal="true" aria-labelledby="age-title">
      <Photo photo={photo} className={styles.photo} sizes="(min-width: 600px) 600px, 100vw" priority />
      <div className={styles.box}>
        <span className={styles.mark}>
          <Mark size={32} />
        </span>
        <h2 id="age-title" className={styles.title}>
          {t.title}
        </h2>
        <p className={styles.text}>{t.text}</p>
        <span className={styles.rule} aria-hidden="true" />
        <div className={styles.actions}>
          <button ref={button} type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={confirm}>
            {t.confirm}
          </button>
          <a className="sg-btn sg-btn--text sg-btn--block" href="https://www.google.com" rel="noreferrer">
            {t.leave}
          </a>
        </div>
      </div>
    </div>
  );
}
