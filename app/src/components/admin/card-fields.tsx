"use client";

import { useState } from "react";
import type { CardType } from "@/domain/game-kinds";
import type { I18n } from "@/i18n/field";
import { I18nInput, SelectInput, type Option } from "./fields";
import styles from "./admin.module.css";

// One card's fields. The type select offers only what the pack's kind holds; options A/B show for choice and guess.

const LEVELS: Option[] = [1, 2, 3, 4, 5].map((n) => ({ value: String(n), label: `${n}${n === 1 ? " (kerge)" : n === 5 ? " (sügav)" : ""}` }));

const BODY_LABEL: Record<CardType, string> = {
  question: "Küsimus",
  choice: "Sissejuhatus (valikuline)",
  task: "Ülesanne",
  guess: "Küsimus",
  challenge: "Väljakutse",
};

export function CardFields({
  types,
  defaultType,
  defaultLevel = 1,
  body,
  optionA,
  optionB,
  surpriseNote,
  autoFocus = false,
}: {
  types: Option[];
  defaultType: CardType;
  defaultLevel?: number;
  body?: I18n;
  optionA?: I18n;
  optionB?: I18n;
  /** Shown under the type select (this_or_that: what a "task" is there). */
  surpriseNote?: string;
  autoFocus?: boolean;
}) {
  const [type, setType] = useState<CardType>(defaultType);
  const withOptions = type === "choice" || type === "guess";
  return (
    <div>
      <div className={styles.grid}>
        {types.length > 1 ? (
          <SelectInput name="type" label="Tüüp" options={types} value={type} onChange={(v) => setType(v as CardType)} hint={surpriseNote} />
        ) : (
          <div className="sg-field">
            <span className={styles.label}>Tüüp</span>
            <input type="hidden" name="type" value={type} />
            <span>{types[0]?.label}</span>
          </div>
        )}
        <SelectInput name="level" label="Tase" options={LEVELS} defaultValue={String(defaultLevel)} />
      </div>
      <I18nInput
        name="body"
        label={BODY_LABEL[type]}
        defaultValue={body}
        required={type !== "choice"}
        multiline
        rows={2}
        maxLength={1000}
        autoFocusOnReset={autoFocus && type !== "choice"}
      />
      {withOptions ? (
        <div className={styles.grid2}>
          <I18nInput name="optionA" label={type === "guess" ? "Vastus A" : "Variant A"} defaultValue={optionA} required={type === "choice"} maxLength={1000} autoFocusOnReset={autoFocus && type === "choice"} />
          <I18nInput name="optionB" label={type === "guess" ? "Vastus B" : "Variant B"} defaultValue={optionB} required={type === "choice"} maxLength={1000} />
        </div>
      ) : null}
      {type === "guess" ? <p className={styles.hint}>Arvamiskaardil võib vastusevariandid tühjaks jätta: siis on vastus vaba.</p> : null}
    </div>
  );
}
