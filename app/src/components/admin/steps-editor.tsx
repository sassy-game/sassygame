"use client";

import { useEffect, useRef, useState } from "react";
import type { I18n } from "@/i18n/field";
import { I18nInput, PrefixErrors } from "./fields";
import { markFormChanged } from "./form-change";
import styles from "./admin.module.css";

// The ordered steps of a scenario: add, remove, move. Each step is a translatable text; the inputs are named
// steps.et[], steps.en[], steps.ru[] in step order (domain/admin/scenarios.ts zips them back). Rows are keyed, so moving
// one moves its inputs with what was typed in them.

type Row = { key: number; value: I18n };

export function StepsEditor({ defaultValue }: { defaultValue: I18n[] }) {
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((value, i) => ({ key: i, value })));
  const [next, setNext] = useState(defaultValue.length);
  const [added, setAdded] = useState<number | null>(null);
  const list = useRef<HTMLDivElement>(null);

  // adding, removing or moving a step fires no input event: tell an autosave form (compared, so a re-run does nothing)
  const lastRows = useRef(rows);
  useEffect(() => {
    if (lastRows.current === rows) return;
    lastRows.current = rows;
    markFormChanged(list.current);
  }, [rows]);

  // a new step gets the focus, so its text can be typed right away
  useEffect(() => {
    if (added === null) return;
    list.current?.querySelector<HTMLElement>(`[data-step="${added}"] textarea:not([hidden])`)?.focus();
  }, [added]);

  const move = (i: number, d: -1 | 1) =>
    setRows((r) => {
      const j = i + d;
      if (j < 0 || j >= r.length) return r;
      const copy = [...r];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });

  return (
    <fieldset className={styles.fieldset}>
      <legend>Sammud ({rows.length})</legend>
      <div className={styles.steps} ref={list}>
        {rows.map((row, i) => (
          <div key={row.key} className={styles.step} data-step={row.key}>
            <span className={styles.itemNo}>{i + 1}.</span>
            <I18nInput name="steps" arrayName label={`Samm ${i + 1}`} defaultValue={row.value} multiline rows={2} />
            <div className={styles.stepTools}>
              <button type="button" className={styles.iconBtn} title="Üles" aria-label={`Samm ${i + 1} üles`} disabled={i === 0} onClick={() => move(i, -1)}>
                ↑
              </button>
              <button type="button" className={styles.iconBtn} title="Alla" aria-label={`Samm ${i + 1} alla`} disabled={i === rows.length - 1} onClick={() => move(i, 1)}>
                ↓
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                data-danger
                title="Eemalda"
                aria-label={`Eemalda samm ${i + 1}`}
                onClick={() => setRows((r) => r.filter((x) => x.key !== row.key))}
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className={styles.row}>
        <button
          type="button"
          className="sg-btn sg-btn--ghost"
          onClick={() => {
            setRows((r) => [...r, { key: next, value: {} }]);
            setAdded(next);
            setNext((n) => n + 1);
          }}
        >
          + Lisa samm
        </button>
        <span className={styles.hint}>Tühjad sammud jäetakse salvestamisel välja.</span>
      </p>
      <PrefixErrors prefix="steps" />
    </fieldset>
  );
}
