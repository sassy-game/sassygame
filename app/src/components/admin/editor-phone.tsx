"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { ContentStatus } from "@/domain/admin/publish";
import { Icon } from "./icons";
import { StatusDialogs, statusLabel, type Checks, type SetStatus } from "./publish";
import { BarAction } from "./shell";
import { TryLink } from "./try-link";
import styles from "./admin.module.css";

// An editor on a phone (phone-pass 3.6, 3.9, 3.10): under the top bar its status tag (a tap publishes or hides) and one
// line of facts, and for a pack one switch between its views (Kaardid, Tekstid, Seaded). The top bar's "…" holds what
// the wide page head shows as buttons (preview, the store page, publish or hide, the settings). A wider screen shows none
// of this: the page head and the inspector are as they were.

const STATUS: Record<ContentStatus, ["ok" | "warn" | "off", string]> = {
  draft: ["warn", "Mustand"],
  published: ["ok", "Avaldatud"],
  archived: ["off", "Arhiivis"],
};

type View = { value: string; label: ReactNode };

export function EditorPhone({
  what,
  status,
  tag,
  facts,
  checks,
  setStatus,
  links,
  menuLabel,
  settings = false,
  views,
  initial,
  children,
}: {
  what: "pack" | "post";
  status: ContentStatus;
  /** the tag's words when they are not the status's own (an article waiting for its date) */
  tag?: string;
  facts: ReactNode;
  checks: Checks;
  setStatus: SetStatus;
  /** pages to open: in a new tab (the store page), or `here` in this one after the waiting saves ("Proovi läbi") */
  links: { href: string; label: string; here?: boolean }[];
  /** the "…" button's name: what is in the menu */
  menuLabel: string;
  /** the menu opens the inspector ("Seaded") */
  settings?: boolean;
  /** the editor's views; its parts are marked `data-pane` with a view's value */
  views?: View[];
  initial?: string;
  children?: ReactNode;
}) {
  const [statusOpen, setStatusOpen] = useState(false);
  const [view, setView] = useState(initial ?? views?.[0]?.value ?? "");
  const [tone, word] = STATUS[status];
  const sub = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [subH, setSubH] = useState(0);

  // the form's language switch sticks under this bar (--sub-h)
  useEffect(() => {
    const el = sub.current;
    if (!el || !views) return;
    const ro = new ResizeObserver(([e]) => setSubH(Math.round(e.borderBoxSize?.[0]?.blockSize ?? e.contentRect.height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [views]);

  // a view's texts on a wide screen sit in a closed <details>; its own view shows them open
  useEffect(() => {
    if (!views) return;
    for (const d of wrap.current?.querySelectorAll<HTMLDetailsElement>(`[data-pane="${view}"] > details`) ?? []) if (!d.open) d.open = true;
  }, [view, views]);

  const choose = (v: string) => {
    if (v === view) return;
    setView(v);
    if (window.scrollY > 0) window.scrollTo({ top: 0 });
  };

  return (
    <>
      <div ref={sub} className={`${styles.subBar} ${styles.phoneOnly}`} data-sticky={views ? "" : undefined}>
        <div className={styles.subFacts}>
          <button type="button" className={styles.statusTag} aria-label={`Olek: ${(tag ?? word).toLowerCase()}. ${statusLabel(what, status)}`} onClick={() => setStatusOpen(true)}>
            <span className={styles.badge} data-tone={tag ? "info" : tone}>
              {tag ?? word}
              <Icon name="down" size={14} />
            </span>
          </button>
          <span className={styles.headFacts}>{facts}</span>
        </div>
        {views ? (
          <span className={`${styles.seg} ${styles.subViews}`} role="group" aria-label="Vaade">
            {views.map((v) => (
              <button key={v.value} type="button" aria-pressed={view === v.value} onClick={() => choose(v.value)}>
                {v.label}
              </button>
            ))}
          </span>
        ) : null}
      </div>

      <BarAction>
        <EditorMenu label={menuLabel}>
          {links.map((l) =>
            l.here ? (
              <TryLink key={l.href} href={l.href} role="menuitem">
                {l.label}
              </TryLink>
            ) : (
              <a key={l.href} href={l.href} target="_blank" rel="noreferrer" role="menuitem">
                {l.label} ↗
              </a>
            ),
          )}
          {settings ? (
            <button type="button" role="menuitem" onClick={() => window.dispatchEvent(new Event("sg:inspector"))}>
              Seaded
            </button>
          ) : null}
          <button type="button" role="menuitem" onClick={() => setStatusOpen(true)}>
            {statusLabel(what, status)}
          </button>
        </EditorMenu>
      </BarAction>
      <StatusDialogs what={what} status={status} checks={checks} setStatus={setStatus} open={statusOpen} onClose={() => setStatusOpen(false)} />

      {views ? (
        <div ref={wrap} className={styles.editorViews} data-view={view} style={{ "--sub-h": `${subH}px` } as CSSProperties}>
          {children}
        </div>
      ) : (
        children
      )}
    </>
  );
}

/** The top bar's "…": a small menu under it; a tap on an item, elsewhere or Escape closes it. */
function EditorMenu({ label, children }: { label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  return (
    <div ref={ref} className={styles.barMenu}>
      <button type="button" className={styles.barMore} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <Icon name="more" size={22} />
      </button>
      {open ? (
        <div className={styles.menuPanel} role="menu" onClick={() => setOpen(false)}>
          {children}
        </div>
      ) : null}
    </div>
  );
}
