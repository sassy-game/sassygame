"use client";

import { useState } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import styles from "./admin.module.css";

const NAME: Record<Locale, string> = { et: "Eesti", en: "Inglise", ru: "Vene" };

/** A letter that has gone, as its readers got it, in each language. */
export function SentLetter({ letters }: { letters: Record<Locale, { subject: string; html: string }> }) {
  const [lang, setLang] = useState<Locale>("et");
  const { subject, html } = letters[lang];
  return (
    <section className={styles.preview} data-open aria-label="Saadetud kiri">
      <span className={styles.seg} role="group" aria-label="Kirja keel">
        {LOCALES.map((l) => (
          <button key={l} type="button" aria-pressed={lang === l} onClick={() => setLang(l)}>
            {NAME[l]}
          </button>
        ))}
      </span>
      <div className={`${styles.previewBody} ${styles.mailFrame}`}>
        <p>{subject}</p>
        <iframe title="Saadetud kiri" sandbox="" srcDoc={html} />
      </div>
    </section>
  );
}
