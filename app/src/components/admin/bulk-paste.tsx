"use client";

import { useId, useMemo, useState } from "react";
import { parseBulkCards, parseBulkTranslations, type ExistingCard } from "@/domain/admin/card-bulk";
import type { CardType } from "@/domain/game-kinds";
import { LOCALES, type Locale } from "@/i18n/config";
import { FieldError, type Option } from "./fields";
import styles from "./admin.module.css";

// Fast entry: many cards at once, one per line, in Estonian or another language; or the translation of the cards
// already there, line by line in their order. The same parser as the server's shows what will be saved, live.

const LANG: Record<Locale, string> = { et: "eesti", en: "inglise", ru: "vene" };

const FORMAT: Record<CardType, string> = {
  question: "Üks küsimus rea kohta.",
  task: "Üks ülesanne rea kohta.",
  challenge: "Üks väljakutse rea kohta.",
  choice: "„A | B“ või „sissejuhatus | A | B“ rea kohta.",
  guess: "„küsimus“ või „küsimus | A | B“ rea kohta.",
};

export function BulkPasteFields({ types, existing }: { types: Option[]; existing: ExistingCard[] }) {
  const id = useId();
  const [mode, setMode] = useState<"add" | "translate">("add");
  const [type, setType] = useState<CardType>((types[0]?.value ?? "question") as CardType);
  const [level, setLevel] = useState(1);
  const [lang, setLang] = useState<Locale>("et");
  const [text, setText] = useState("");

  const preview = useMemo(() => {
    if (!text.trim()) return null;
    if (mode === "add") {
      const r = parseBulkCards(text, { type, level });
      return { ok: r.cards.map((c) => [c.level, c.body, c.optionA, c.optionB].filter(Boolean).join(" · ")), errors: r.errors };
    }
    const r = parseBulkTranslations(text, existing);
    return { ok: r.updates.map((u) => [u.body, u.optionA, u.optionB].filter(Boolean).join(" · ")), errors: r.errors };
  }, [text, mode, type, level, existing]);

  return (
    <div>
      <div className={styles.grid}>
        <div className="sg-field">
          <span className={styles.label}>Mida teha</span>
          <label className="sg-check">
            <input type="radio" name="mode" value="add" checked={mode === "add"} onChange={() => setMode("add")} /> Lisa uued kaardid
          </label>
          <label className="sg-check">
            <input type="radio" name="mode" value="translate" checked={mode === "translate"} onChange={() => setMode("translate")} disabled={!existing.length} /> Lisa tõlge olemasolevatele ({existing.length})
          </label>
        </div>
        <div className="sg-field">
          <label htmlFor={`${id}-lang`}>Keel</label>
          <select id={`${id}-lang`} name="lang" className="sg-select" value={lang} onChange={(e) => setLang(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {l.toUpperCase()} ({LANG[l]})
              </option>
            ))}
          </select>
        </div>
        {mode === "add" ? (
          <>
            {types.length > 1 ? (
              <div className="sg-field">
                <label htmlFor={`${id}-type`}>Tüüp</label>
                <select id={`${id}-type`} name="type" className="sg-select" value={type} onChange={(e) => setType(e.target.value as CardType)}>
                  {types.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input type="hidden" name="type" value={type} />
            )}
            <div className="sg-field">
              <label htmlFor={`${id}-level`}>Tase, kui rea ees numbrit pole</label>
              <select id={`${id}-level`} name="level" className="sg-select" value={level} onChange={(e) => setLevel(Number(e.target.value))}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </>
        ) : null}
      </div>
      <div className="sg-field" data-autofocus>
        <label htmlFor={`${id}-text`}>Read</label>
        <textarea
          id={`${id}-text`}
          name="text"
          className="sg-textarea"
          rows={8}
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck
          lang={lang}
          placeholder={mode === "add" ? (type === "choice" ? "Kael | Selg\nSuudlus | Aeglane | Ootamatu" : "Mis pani sind täna naeratama?\n[3] Mida sa ihaldad?") : "Rida 1 → kaart 1, rida 2 → kaart 2 …"}
        />
        <span className={styles.hint}>
          {mode === "add" ? (
            <>
              {FORMAT[type]} Tühjad read jäetakse vahele. Rea ees <span className={styles.code}>[3]</span> annab kaardile taseme 3. Tekst läheb {LANG[lang]} keelde.
            </>
          ) : (
            <>Iga rida täidab järjest ühe olemasoleva kaardi {LANG[lang]} teksti. Valiku- ja arvamiskaardil pane variantide vahele püstkriips |, nagu lisades. Tühjad read jäetakse vahele.</>
          )}
        </span>
        <FieldError name="text" />
      </div>
      {preview ? (
        <div className={styles.pastePreview} aria-live="polite">
          <ol>
            {preview.ok.map((line, i) => (
              <li key={i}>{line}</li>
            ))}
          </ol>
          {preview.errors.length ? (
            <p className={styles.fieldError} style={{ padding: "0 0.6rem 0.4rem" }}>
              {preview.errors.map((e) => (e.line ? `Rida ${e.line}: ${e.message}` : e.message)).join("\n")}
            </p>
          ) : null}
        </div>
      ) : null}
      <p className={styles.hint}>
        {preview ? `${preview.ok.length} ${mode === "add" ? "uut kaarti" : "tõlget"}${preview.errors.length ? `, ${preview.errors.length} viga` : ""}.` : null}
      </p>
    </div>
  );
}
