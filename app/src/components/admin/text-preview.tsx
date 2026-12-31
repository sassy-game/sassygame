"use client";

import { useEffect, useRef, useState } from "react";
import { Body } from "@/components/content/body";
import prose from "@/components/content/prose.module.css";
import journal from "@/components/journal/journal.module.css";
import { LOCALES, type Locale } from "@/i18n/config";
import { useAdminForm } from "./form-context";
import styles from "./admin.module.css";

// What the reader will see, beside the text while it is written (17.12): the title, the short intro and the text in the
// site's own type on black, in the language last typed in. On a wide editor it stands beside the fields and stays in view;
// on a narrower one it folds under them behind "Näita eelvaadet". Nothing here is saved: it only reads the form's fields.

type Names = { title: string; lead?: string; body: string };
type Texts = { title: string; lead: string; body: string };

const LANG: Record<Locale, string> = { et: "eesti keeles", en: "inglise keeles", ru: "vene keeles" };

export function TextPreview({ names }: { names: Names }) {
  const ref = useRef<HTMLElement>(null);
  const { lang: formLang, langVersion } = useAdminForm();
  // the language last typed in wins until the form's own switch is used again
  const [typed, setTyped] = useState<{ lang: Locale; version: number } | null>(null);
  const lang: Locale = typed && typed.version === langVersion ? typed.lang : formLang;
  const [texts, setTexts] = useState<Record<Locale, Texts> | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const value = (name: string | undefined, l: Locale) =>
      name ? (form.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[name="${CSS.escape(`${name}.${l}`)}"]`)?.value ?? "") : "";
    const read = () =>
      setTexts(
        Object.fromEntries(LOCALES.map((l) => [l, { title: value(names.title, l), lead: value(names.lead, l), body: value(names.body, l) }])) as Record<
          Locale,
          Texts
        >,
      );
    const own = new Set([names.title, names.lead, names.body].filter(Boolean));
    const langOf = (e: Event) => {
      const name = (e.target as HTMLInputElement | null)?.name ?? "";
      const m = /^(.+)\.(et|en|ru)$/.exec(name);
      if (m && own.has(m[1])) setTyped({ lang: m[2] as Locale, version: langVersion });
    };
    const onInput = (e: Event) => {
      langOf(e);
      read();
    };
    read();
    form.addEventListener("input", onInput);
    form.addEventListener("sg:changed", onInput);
    form.addEventListener("focusin", langOf);
    return () => {
      form.removeEventListener("input", onInput);
      form.removeEventListener("sg:changed", onInput);
      form.removeEventListener("focusin", langOf);
    };
  }, [names.title, names.lead, names.body, langVersion]);

  const t = texts?.[lang];
  const empty = !t || (!t.title.trim() && !t.lead.trim() && !t.body.trim());

  return (
    <section ref={ref} className={styles.preview} data-open={open || undefined} aria-label="Eelvaade">
      <div className={styles.previewHead}>
        <span>Nii näeb seda lugeja, {LANG[lang]}</span>
        <button type="button" className={`sg-btn sg-btn--ghost sg-btn--sm ${styles.previewToggle}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Peida eelvaade" : "Näita eelvaadet"}
        </button>
      </div>
      <div className={styles.previewBody}>
        {empty ? (
          <p className={styles.previewEmpty}>Kirjuta tekst ja näed siin, kuidas see saidil välja näeb.</p>
        ) : (
          <article>
            {t.title.trim() ? <h1 aria-level={2} className={journal.title}>{t.title}</h1> : null}
            {t.lead.trim() ? <p className={journal.standfirst}>{t.lead}</p> : null}
            <Body className={`${prose.prose} ${styles.previewText}`} text={t.body} />
          </article>
        )}
      </div>
    </section>
  );
}
