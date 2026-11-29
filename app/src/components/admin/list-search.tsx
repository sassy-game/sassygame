"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// Search that filters a short list in the browser as you type (docs/design/admin.md 5): packs, articles, codes,
// creators. Rows carry data-search (lower case); the ones that do not match are hidden. No results names the search.
// "/" focuses the field when nothing else has the focus.

/** "/" focuses the field `id` when the focus is not in a field already. */
export function useSlashFocus(id: string) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault();
      document.getElementById(id)?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [id]);
}

export function ListSearch({ listId, label, placeholder, clearHref }: { listId: string; label: string; placeholder?: string; clearHref?: string }) {
  const [q, setQ] = useState("");
  const [shown, setShown] = useState<number | null>(null);
  const query = useRef("");
  const id = useId();

  // hides the rows that do not match; run on typing, and again when the list changes (a save brought new rows)
  const apply = useCallback(() => {
    const list = document.getElementById(listId);
    if (!list) return;
    const needle = query.current.trim().toLowerCase();
    let n = 0;
    for (const row of list.querySelectorAll<HTMLElement>("[data-search]")) {
      const hit = !needle || (row.dataset.search ?? "").includes(needle);
      if (row.hidden === hit) row.hidden = !hit;
      if (hit) n++;
    }
    setShown(needle ? n : null);
  }, [listId]);
  const search = (v: string) => {
    query.current = v;
    setQ(v);
    apply();
  };

  useEffect(() => {
    const list = document.getElementById(listId);
    if (!list) return;
    const watch = new MutationObserver(() => apply());
    watch.observe(list, { childList: true });
    return () => watch.disconnect();
  }, [listId, apply]);

  useSlashFocus(id);

  return (
    <div className={styles.listSearch}>
      <label htmlFor={id} className={styles.visuallyHidden}>
        {label}
      </label>
      <span className={styles.searchBox}>
        <Icon name="search" />
        <input
          id={id}
          type="search"
          className="sg-input"
          value={q}
          placeholder={placeholder ?? label}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") search("");
          }}
          autoComplete="off"
        />
      </span>
      {shown === 0 ? (
        <p className={styles.noResults} role="status">
          „{q.trim()}“ ei leitud.{" "}
          <button type="button" className={styles.linkBtn} onClick={() => search("")}>
            Tühista otsing
          </button>
          {clearHref ? (
            <>
              {" · "}
              <a href={clearHref}>Tühista otsing ja filter</a>
            </>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
