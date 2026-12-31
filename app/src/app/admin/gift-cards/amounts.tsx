"use client";

import { useEffect, useRef, useState } from "react";
import { AdminForm } from "@/components/admin/admin-form";
import { CheckInput, PrefixErrors } from "@/components/admin/fields";
import { markFormChanged } from "@/components/admin/form-change";
import { Icon } from "@/components/admin/icons";
import { ui } from "@/components/admin/ui";
import { useRestore } from "@/components/admin/use-restore";
import { saveGiftShopAction } from "../_actions/gift-cards";
import styles from "./gift-cards.module.css";

/**
 * "Summad poes": the amounts a buyer picks from, one small field each. An amount is saved when its field is left: a
 * half-typed one ("2" of "25") must never be on sale.
 */
export function GiftAmounts({ enabled, amounts, max }: { enabled: boolean; amounts: string[]; max: number }) {
  const [rows, setRows] = useState(() => amounts.map((value, key) => ({ key, value })));
  const next = useRef(amounts.length);
  const box = useRef<HTMLDivElement>(null);
  const before = useRef(rows);
  useRestore(box, (values) => {
    const kept = values("amounts[]");
    if (kept?.length) setRows(kept.map((value) => ({ key: next.current++, value })));
  });

  useEffect(() => {
    if (before.current === rows) return;
    const added = rows.length > before.current.length;
    before.current = rows;
    // a new row is empty: nothing to save yet, only somewhere to type
    if (added) [...(box.current?.querySelectorAll("input") ?? [])].at(-1)?.focus();
    else markFormChanged(box.current);
  }, [rows]);

  return (
    <AdminForm autosave action={saveGiftShopAction}>
      <CheckInput name="enabled" label="Poes saab osta kinkekaarti" defaultChecked={enabled} hint="Väljas olles uusi kaarte osta ei saa. Juba ostetud ja kingitud kaardid kehtivad edasi." />
      <div className="sg-field" ref={box}>
        <ul className={styles.amounts} aria-label="Summad">
          {rows.map((r) => (
            <li key={r.key} data-save="blur">
              <input className="sg-input" name="amounts[]" inputMode="decimal" maxLength={6} defaultValue={r.value} aria-label="Summa eurodes" autoComplete="off" />
              <span aria-hidden="true">€</span>
              <button type="button" className={ui.iconBtn} aria-label="Võta summa ära" disabled={rows.length < 2} onClick={() => setRows((l) => l.filter((x) => x.key !== r.key))}>
                <Icon name="x" size={14} />
              </button>
            </li>
          ))}
          {rows.length < max ? (
            <li className={styles.add}>
              <button type="button" className="sg-btn sg-btn--ghost" onClick={() => setRows((l) => [...l, { key: next.current++, value: "" }])}>
                + Summa
              </button>
            </li>
          ) : null}
        </ul>
        <PrefixErrors prefix="amounts" />
      </div>
    </AdminForm>
  );
}
