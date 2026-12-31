"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useTransition } from "react";
import { Icon } from "./icons";
import { useSlashFocus } from "./list-search";
import styles from "./admin.module.css";

// Search that asks the server (docs/design/admin.md 5): orders and users. 250 ms after the last keystroke the query
// goes into the address (?q=), the rest of the address stays and the page number goes back to the first. Enter searches
// at once, Escape clears. The field is uncontrolled, so a re-render never takes a keystroke away.

const WAIT = 250;

export function ServerSearch({
  label,
  placeholder,
  value,
  param = "q",
  take,
}: {
  label: string;
  placeholder?: string;
  value: string;
  param?: string;
  /** Looks at the words first: true when it deals with them itself, so they do not go into the address (a gift card's code). */
  take?: (q: string) => Promise<boolean>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const input = useRef<HTMLInputElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(0);
  const id = useId();
  useSlashFocus(id);

  // a link changed the search ("Tühista otsing"): show it, unless the field is being typed in
  useEffect(() => {
    const el = input.current;
    if (el && document.activeElement !== el && el.value !== value) el.value = value;
  }, [value]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const go = async (raw: string) => {
    window.clearTimeout(timer.current);
    const turn = ++latest.current;
    const q = raw.trim();
    if (take && ((await take(q)) || turn !== latest.current)) return;
    const url = new URL(window.location.href);
    if (q === (url.searchParams.get(param) ?? "")) return;
    if (q) url.searchParams.set(param, q);
    else url.searchParams.delete(param);
    url.searchParams.delete("page");
    start(() => router.replace(url.pathname + url.search, { scroll: false }));
  };

  return (
    <div className={styles.listSearch}>
      <label htmlFor={id} className={styles.visuallyHidden}>
        {label}
      </label>
      <span className={styles.searchBox}>
        <Icon name="search" />
        <input
          id={id}
          ref={input}
          type="search"
          className="sg-input"
          defaultValue={value}
          placeholder={placeholder ?? label}
          onChange={(e) => {
            const v = e.target.value;
            window.clearTimeout(timer.current);
            timer.current = window.setTimeout(() => void go(v), WAIT);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void go(e.currentTarget.value);
            } else if (e.key === "Escape" && e.currentTarget.value) {
              e.currentTarget.value = "";
              void go("");
            }
          }}
          autoComplete="off"
          aria-busy={pending || undefined}
        />
        {pending ? (
          <span className={styles.searchBusy} role="status">
            Otsin…
          </span>
        ) : null}
      </span>
    </div>
  );
}
