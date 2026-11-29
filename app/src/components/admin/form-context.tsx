"use client";

import { createContext, useContext } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import styles from "./admin.module.css";

// What every admin form shares with its fields: the messages per field ("slug", "title.et", "_" = the form), the language
// the translatable fields show, and whether a save is running.

export type FormCtxValue = { errors: Record<string, string>; lang: Locale; langVersion: number; pending: boolean };
export const FormCtx = createContext<FormCtxValue>({ errors: {}, lang: "et", langVersion: 0, pending: false });
export const useAdminForm = () => useContext(FormCtx);

/** One switch that moves every translatable field of a form to ET, EN or RU. */
export function FormLangSwitch({ lang, onChange }: { lang: Locale; onChange: (l: Locale) => void }) {
  return (
    <div className={styles.labelRow} style={{ marginBottom: "0.6rem", justifyContent: "flex-end" }}>
      <span className={styles.langSwitch}>
        Tõlked:
        <span className={styles.tabs} role="tablist" aria-label="Kõigi väljade keel">
          {LOCALES.map((l) => (
            <button key={l} type="button" role="tab" className={styles.tab} aria-selected={lang === l} onClick={() => onChange(l)}>
              {l.toUpperCase()}
            </button>
          ))}
        </span>
      </span>
    </div>
  );
}
