"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import styles from "./admin.module.css";

// What every admin form shares with its fields: the messages per field ("slug", "title.et", "_" = the form), the language
// the translatable fields show, and whether a save is running.

export type FormCtxValue = { errors: Record<string, string>; lang: Locale; langVersion: number; pending: boolean };
export const FormCtx = createContext<FormCtxValue>({ errors: {}, lang: "et", langVersion: 0, pending: false });
export const useAdminForm = () => useContext(FormCtx);

const LANG_NAME: Record<Locale, string> = { et: "Eesti", en: "Inglise", ru: "Vene" };
const NO_GAPS: Record<Locale, boolean> = { et: false, en: false, ru: false };

/** Which languages miss a text that Estonian has, in the translatable fields of `form` (the inputs I18nInput names). */
function gapsIn(form: HTMLFormElement): Record<Locale, boolean> {
  const gaps = { ...NO_GAPS };
  const fields = form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('[lang="et"][name$=".et"], [lang="et"][name$=".et[]"]');
  const seen = new Set<string>();
  for (const et of fields) {
    if (seen.has(et.name)) continue;
    seen.add(et.name);
    const own = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[name="${CSS.escape(et.name)}"]`)];
    for (const l of ["en", "ru"] as const) {
      const other = [...form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[name="${CSS.escape(et.name.replace(/\.et(\[\])?$/, `.${l}$1`))}"]`)];
      if (own.some((e, i) => e.value.trim() && !other[i]?.value.trim())) gaps[l] = true;
    }
  }
  return gaps;
}

/**
 * One switch that moves every translatable field of a form to ET, EN or RU. On a phone it is the form's only language
 * switch (the fields lose their own tabs), full width under the top bar, a dot on a language that misses a text that
 * Estonian has (phone-pass 3.10).
 */
export function FormLangSwitch({ lang, onChange }: { lang: Locale; onChange: (l: Locale) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [gaps, setGaps] = useState(NO_GAPS);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const check = () => {
      const next = gapsIn(form);
      setGaps((g) => (LOCALES.every((l) => g[l] === next[l]) ? g : next));
    };
    check();
    form.addEventListener("input", check);
    form.addEventListener("sg:changed", check);
    return () => {
      form.removeEventListener("input", check);
      form.removeEventListener("sg:changed", check);
    };
  }, []);
  return (
    <>
      <div className={`${styles.labelRow} ${styles.wideOnly}`} style={{ marginBottom: "0.6rem", justifyContent: "flex-end" }}>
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
      <div ref={ref} className={`${styles.formLangPhone} ${styles.phoneOnly}`}>
        <span className={styles.seg} role="group" aria-label="Kõigi väljade keel">
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              aria-pressed={lang === l}
              data-miss={gaps[l] || undefined}
              aria-label={gaps[l] ? `${LANG_NAME[l]}, tõlge puudub` : undefined}
              onClick={() => onChange(l)}
            >
              {LANG_NAME[l]}
            </button>
          ))}
        </span>
      </div>
    </>
  );
}
