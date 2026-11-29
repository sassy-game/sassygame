"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { LOCALES } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { I18nInput, PrefixErrors } from "./fields";
import { markFormChanged } from "./form-change";
import { Icon } from "./icons";
import { useFlip } from "./motion";
import styles from "./admin.module.css";
import table from "./card-table.module.css";

// The ordered steps of a scenario: add, remove, move. Each step is a translatable text; the inputs are named
// steps.et[], steps.en[], steps.ru[] in step order (domain/admin/scenarios.ts zips them back). Rows are keyed, so moving
// one moves its inputs with what was typed in them.
//
// The card table's keys (docs/design/admin.md 4): Enter goes to the same language in the next step (on the last one it
// starts a new step), Shift+Enter is a line break, ↑ ↓ on the first or last line go to the step above or below,
// Alt+↑ / Alt+↓ move the step, Ctrl/Cmd+Backspace removes it, with 7 s to take it back (Ctrl/Cmd+Z). Steps glide to their
// new places (motion.ts).

type Row = { key: number; value: I18n };
type Removed = { id: number; row: Row; at: number; no: number };

const UNDO_MS = 7000;

export function StepsEditor({ defaultValue }: { defaultValue: I18n[] }) {
  const [rows, setRows] = useState<Row[]>(() => defaultValue.map((value, i) => ({ key: i, value })));
  const next = useRef(defaultValue.length);
  /** where the focus goes after the rows change: a step and a language */
  const [focus, setFocus] = useState<{ key: number; lang: string | null; end?: boolean } | null>(null);
  const [removed, setRemoved] = useState<Removed | null>(null);
  const removedSeq = useRef(0);
  const list = useRef<HTMLDivElement>(null);
  const snap = useFlip(list);

  // adding, removing or moving a step fires no input event: tell an autosave form (compared, so a re-run does nothing)
  const lastRows = useRef(rows);
  useEffect(() => {
    if (lastRows.current === rows) return;
    lastRows.current = rows;
    markFormChanged(list.current);
  }, [rows]);

  // the focus after a change (a new step, a move, a removal): the same language where it is shown, else the one shown
  useEffect(() => {
    if (!focus) return;
    const step = list.current?.querySelector<HTMLElement>(`[data-step="${focus.key}"]`);
    const el =
      (focus.lang ? step?.querySelector<HTMLTextAreaElement>(`textarea[lang="${focus.lang}"]:not([hidden])`) : null) ??
      step?.querySelector<HTMLTextAreaElement>("textarea:not([hidden])");
    if (!el) return;
    el.focus();
    if (focus.end) el.setSelectionRange(el.value.length, el.value.length);
  }, [focus]);

  // the take-back toast: gone after 7 s; Ctrl/Cmd+Z while it is up
  useEffect(() => {
    if (!removed) return;
    const t = setTimeout(() => setRemoved((x) => (x?.id === removed.id ? null : x)), Math.max(0, removed.at + UNDO_MS - Date.now()));
    const onKey = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo(removed);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `undo` is the same work every render; only `removed` matters
  }, [removed]);

  /** What is typed in a step now (the inputs are not controlled). */
  const current = (row: Row): I18n => {
    const step = list.current?.querySelector(`[data-step="${row.key}"]`);
    return Object.fromEntries(LOCALES.map((l) => [l, step?.querySelector<HTMLTextAreaElement>(`textarea[lang="${l}"]`)?.value ?? row.value[l] ?? ""]));
  };

  const add = (at: number, lang: string | null = null) => {
    const key = next.current++;
    snap();
    setRows((r) => [...r.slice(0, at), { key, value: {} }, ...r.slice(at)]);
    setFocus({ key, lang });
  };

  const move = (i: number, d: -1 | 1, lang: string | null = null) => {
    const j = i + d;
    if (j < 0 || j >= rows.length) return;
    const copy = [...rows];
    [copy[i], copy[j]] = [copy[j], copy[i]];
    snap();
    setRows(copy);
    // moving the inputs in the page can take the focus away: give it back
    setFocus({ key: rows[i].key, lang, end: true });
  };

  const remove = (i: number, lang: string | null = null) => {
    const row = rows[i];
    const kept: Row = { key: next.current++, value: current(row) };
    snap();
    setRows((r) => r.filter((x) => x.key !== row.key));
    const neighbour = rows[i + 1] ?? rows[i - 1];
    if (neighbour) setFocus({ key: neighbour.key, lang, end: true });
    setRemoved({ id: ++removedSeq.current, row: kept, at: Date.now(), no: i + 1 });
  };

  function undo(r: Removed) {
    snap();
    setRows((x) => [...x.slice(0, r.no - 1), r.row, ...x.slice(r.no - 1)]);
    setFocus({ key: r.row.key, lang: null, end: true });
    setRemoved(null);
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>, i: number) => {
    const ta = e.target;
    if (!(ta instanceof HTMLTextAreaElement)) return;
    const lang = ta.lang || null;
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Enter" && !e.shiftKey && !e.altKey && !mod && !e.nativeEvent.isComposing) {
      e.preventDefault();
      if (i < rows.length - 1) setFocus({ key: rows[i + 1].key, lang, end: true });
      else if (ta.value.trim()) add(rows.length, lang);
      return;
    }
    if (e.altKey && !mod && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      return move(i, e.key === "ArrowUp" ? -1 : 1, lang);
    }
    if (mod && !e.altKey && e.key === "Backspace") {
      e.preventDefault();
      return remove(i, lang);
    }
    if (!e.altKey && !mod && !e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      const up = e.key === "ArrowUp";
      const atEdge = up ? !ta.value.slice(0, ta.selectionStart).includes("\n") : !ta.value.slice(ta.selectionEnd).includes("\n");
      const target = rows[i + (up ? -1 : 1)];
      if (!atEdge || !target) return;
      e.preventDefault();
      setFocus({ key: target.key, lang, end: !up });
    }
  };

  return (
    <fieldset className={styles.fieldset}>
      <legend>Sammud ({rows.length})</legend>
      <div className={styles.steps} ref={list}>
        {rows.map((row, i) => (
          <div key={row.key} className={styles.step} data-step={row.key} data-flip={row.key} onKeyDown={(e) => onKey(e, i)}>
            <span className={styles.itemNo} aria-hidden="true">
              {i + 1}
            </span>
            <I18nInput name="steps" arrayName label={`Samm ${i + 1}`} defaultValue={row.value} multiline rows={2} />
            <div className={styles.stepTools}>
              <button type="button" className={styles.iconBtn} title="Üles (Alt+↑)" aria-label={`Samm ${i + 1} üles`} disabled={i === 0} onClick={() => move(i, -1)}>
                <Icon name="up" size={16} />
              </button>
              <button
                type="button"
                className={styles.iconBtn}
                title="Alla (Alt+↓)"
                aria-label={`Samm ${i + 1} alla`}
                disabled={i === rows.length - 1}
                onClick={() => move(i, 1)}
              >
                <Icon name="down" size={16} />
              </button>
              <button type="button" className={styles.iconBtn} data-danger title="Eemalda (Ctrl+Backspace)" aria-label={`Eemalda samm ${i + 1}`} onClick={() => remove(i)}>
                <Icon name="x" size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
      <p className={styles.row}>
        <button type="button" className="sg-btn sg-btn--ghost" onClick={() => add(rows.length)}>
          + Lisa samm
        </button>
        <span className={styles.hint}>Enter viib järgmisse sammu, viimases alustab uue. Tühjad sammud jäetakse salvestamisel välja.</span>
      </p>
      <PrefixErrors prefix="steps" />
      {removed ? (
        <div className={table.toast} role="status" key={removed.id} style={{ "--undo-ms": `${UNDO_MS}ms` } as CSSProperties}>
          <span>Samm {removed.no} eemaldatud.</span>
          <button type="button" onClick={() => undo(removed)}>
            Võta tagasi
          </button>
        </div>
      ) : null}
    </fieldset>
  );
}
