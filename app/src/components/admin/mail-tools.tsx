"use client";

import { useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { ActionResult } from "./action-result";
import { useAdminForm } from "./form-context";
import { MAIL_SETTINGS_SAVED } from "./mail-settings-form";
import { replace } from "./text-tools";
import styles from "./admin.module.css";

const LANG: Record<Locale, string> = { et: "eesti keeles", en: "inglise keeles", ru: "vene keeles" };

/** Buttons that put a word the shop fills in ("{kood}") where the cursor is in the field `name` below them. */
export function MailWords({ name, words }: { name: string; words: { word: string; label: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const add = (word: string) => {
    const fields = ref.current?.closest("form")?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(`[name^="${name}."]`) ?? [];
    const field = [...fields].find((f) => !f.hidden);
    if (!field) return;
    // where the cursor is; at the end when the field was not being written in
    const here = document.activeElement === field;
    const start = here ? (field.selectionStart ?? field.value.length) : field.value.length;
    const text = `${here || !field.value || /\s$/.test(field.value) ? "" : " "}{${word}}`;
    replace(field, start, here ? (field.selectionEnd ?? start) : start, text, start + text.length, start + text.length);
  };
  return (
    <div ref={ref} className={styles.mailWords}>
      <span>Pood täidab ise:</span>
      {words.map((w) => (
        <button key={w.word} type="button" className={styles.chipLink} onMouseDown={(e) => e.preventDefault()} onClick={() => add(w.word)}>
          + {w.label}
        </button>
      ))}
    </div>
  );
}

type Preview = { subject: string; html: string };

/**
 * The letter as the reader gets it, beside its form: drawn by the server from what is typed (saved or not) in the language
 * the form shows, with made-up facts. "Saada proov mulle" sends exactly this to the admin's own address. On a phone it is
 * folded under "Vaata kirja".
 */
export function MailPreview({
  initial,
  preview,
  proof,
  children,
}: {
  initial: Preview;
  preview: (lang: string, fd: FormData) => Promise<Preview | null>;
  proof: (lang: string, fd: FormData) => Promise<ActionResult>;
  /** More buttons after "Saada proov mulle" (an own letter's "Saada kõigile…"). */
  children?: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const { lang } = useAdminForm();
  const [shown, setShown] = useState(initial);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<ActionResult | null>(null);
  const [sending, start] = useTransition();
  const first = useRef(true);

  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let asked = 0;
    const draw = (wait: number) => {
      clearTimeout(timer);
      const mine = ++asked;
      timer = setTimeout(async () => {
        const next = await preview(lang, new FormData(form)).catch(() => null);
        // a newer change is already on its way
        if (next && mine === asked) setShown(next);
      }, wait);
    };
    const onChange = () => draw(400);
    if (first.current) first.current = false;
    else draw(0);
    form.addEventListener("input", onChange);
    form.addEventListener("sg:changed", onChange);
    const onSettings = () => draw(0);
    window.addEventListener(MAIL_SETTINGS_SAVED, onSettings);
    return () => {
      asked = -1;
      clearTimeout(timer);
      form.removeEventListener("input", onChange);
      form.removeEventListener("sg:changed", onChange);
      window.removeEventListener(MAIL_SETTINGS_SAVED, onSettings);
    };
  }, [lang, preview]);

  const send = () => {
    const form = ref.current?.closest("form");
    if (!form) return;
    setNote(null);
    start(async () => {
      try {
        setNote(await proof(lang, new FormData(form)));
      } catch {
        setNote({ ok: false, errors: { _: "Ei õnnestunud. Kontrolli ühendust ja proovi uuesti." } });
      }
    });
  };

  return (
    <section ref={ref} className={styles.preview} data-open={open || undefined} aria-label="Nii näeb ostja kirja">
      <div className={styles.previewHead}>
        <span>Nii näeb ostja kirja, {LANG[lang]}</span>
        <span className={styles.mailButtons}>
          <button type="button" className={`sg-btn sg-btn--ghost sg-btn--sm ${styles.previewToggle}`} aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "Peida kiri" : "Vaata kirja"}
          </button>
          <button type="button" className="sg-btn sg-btn--ghost sg-btn--sm" disabled={sending} onClick={send}>
            {sending ? "Saadan…" : "Saada proov mulle"}
          </button>
          {children}
        </span>
      </div>
      <p role="status" className={styles.status} data-tone={note?.ok ? "ok" : "bad"} hidden={!note}>
        {note ? (note.ok ? note.message : Object.values(note.errors ?? {})[0]) : ""}
      </p>
      <div className={`${styles.previewBody} ${styles.mailFrame}`}>
        <p data-empty={!shown.subject || undefined}>{shown.subject || "Kirjal ei ole veel teemat"}</p>
        {/* no scripts, no links that lead anywhere: a picture of the letter */}
        <iframe title="Kirja eelvaade" sandbox="" srcDoc={shown.html} />
      </div>
    </section>
  );
}
