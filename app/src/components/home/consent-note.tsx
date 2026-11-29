import Link from "next/link";
import type { Dict } from "@/i18n/dict";
import styles from "./consent-note.module.css";

/** The safety and consent note: every game is voluntary. */
export function ConsentNote({ t, termsHref }: { t: Dict["landing"]["consent"]; termsHref: string }) {
  return (
    <section className={styles.note} aria-labelledby="consent-title">
      <svg className={styles.icon} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <path d="M18 31s-11-6.5-11-15a6 6 0 0 1 11-3.3A6 6 0 0 1 29 16c0 8.5-11 15-11 15z" />
        <path d="M13.5 17.5l3 3 6-6" />
      </svg>
      <div>
        <h2 id="consent-title" className={styles.title}>
          {t.title}
        </h2>
        <p className={styles.text}>{t.text}</p>
        <p className={styles.small}>
          {t.adults} <Link href={termsHref}>{t.link}</Link>
        </p>
      </div>
    </section>
  );
}
