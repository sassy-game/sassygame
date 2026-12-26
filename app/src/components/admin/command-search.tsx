"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { QuietResult } from "@/app/admin/_lib/action";
import type { Hit, HitKind } from "@/domain/admin/search";
import { Dialog } from "./dialog";
import { Icon, type IconName } from "./icons";
import styles from "./admin.module.css";

// Search everywhere (docs/design/admin.md 3 and 4): Ctrl/Cmd+K or the top bar's button. Sections by name at once,
// records from the server as you type; results grouped by kind, ↑ ↓ to move, Enter opens the marked one (the first at
// the start). "?" outside a field shows the keyboard list.

type Search = (q: string) => Promise<QuietResult<Hit[]>>;
export type Jump = { href: string; label: string; icon: IconName };

const MIN = 2;
const WAIT_MS = 160;

const GROUPS: { kind: HitKind | "section"; label: string; icon: IconName }[] = [
  { kind: "section", label: "Mine", icon: "right" },
  { kind: "pack", label: "Pakid", icon: "packs" },
  { kind: "card", label: "Kaardid", icon: "doc" },
  { kind: "scenario", label: "Stsenaariumid", icon: "doc" },
  { kind: "post", label: "Blogi", icon: "doc" },
  { kind: "page", label: "Lehed", icon: "page" },
  { kind: "order", label: "Tellimused", icon: "receipt" },
  { kind: "user", label: "Kasutajad", icon: "users" },
  { kind: "code", label: "Sooduskoodid", icon: "tag" },
  { kind: "gift", label: "Kinkekaardid", icon: "gift" },
  { kind: "creator", label: "Loojad", icon: "link" },
];

type Item = { key: string; group: (typeof GROUPS)[number]; title: string; sub?: string; href: string };

const fold = (s: string) => s.toLocaleLowerCase("et").normalize("NFD").replace(/\p{M}/gu, "");
const editable = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
const noop = () => () => {};
const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const no = () => false;
const otherModal = (mine: HTMLDialogElement | null) => [...document.querySelectorAll("dialog[open]")].some((d) => d !== mine);

export function CommandSearch({ search, jumps }: { search: Search; jumps: Jump[] }) {
  const router = useRouter();
  const ref = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [q, setQ] = useState("");
  const [found, setFound] = useState<{ q: string; hits: Hit[]; failed?: boolean }>({ q: "", hits: [] });
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const mac = useSyncExternalStore(noop, isMac, no);
  const ask = useRef(0);
  const baseId = useId();

  // ---------------------------------------------------------- open, close, the global keys
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "k") {
        if (!ref.current?.open && otherModal(ref.current)) return;
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "?" && !e.ctrlKey && !e.metaKey && !e.altKey && !editable(e.target) && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        setKeysOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      input.current?.focus();
      input.current?.select();
    }
    if (!open && d.open) d.close();
  }, [open]);

  // ---------------------------------------------------------- asking the server, a moment after the last key
  const term = q.trim();
  useEffect(() => {
    if (term.length < MIN) return;
    const n = ++ask.current;
    const t = setTimeout(async () => {
      setBusy(true);
      try {
        const r = await search(term);
        if (n === ask.current) setFound(r.ok ? { q: term, hits: r.value } : { q: term, hits: [], failed: true });
      } catch {
        if (n === ask.current) setFound({ q: term, hits: [], failed: true });
      } finally {
        if (n === ask.current) setBusy(false);
      }
    }, WAIT_MS);
    return () => clearTimeout(t);
  }, [term, search]);

  // ---------------------------------------------------------- what is shown
  const items = useMemo<Item[]>(() => {
    const needle = fold(term);
    const sections = jumps
      .filter((j) => !needle || fold(j.label).includes(needle))
      .map((j) => ({ key: `s:${j.href}`, group: GROUPS[0], title: j.label, href: j.href }));
    const hits = term.length >= MIN ? found.hits : [];
    const records = GROUPS.slice(1).flatMap((g) =>
      hits.filter((h) => h.kind === g.kind).map((h) => ({ key: `${h.kind}:${h.id}`, group: g, title: h.title, sub: h.sub, href: h.href })),
    );
    return [...sections, ...records];
  }, [jumps, found.hits, term]);

  const shownActive = Math.min(active, Math.max(items.length - 1, 0));
  const optionId = (i: number) => `${baseId}-o${i}`;

  useEffect(() => {
    list.current?.querySelector(`[data-i="${shownActive}"]`)?.scrollIntoView({ block: "nearest" });
  }, [shownActive]);

  const go = (href: string) => {
    setOpen(false);
    const url = new URL(href, window.location.href);
    if (url.hash && url.pathname === window.location.pathname && url.search === window.location.search) {
      // the same page: the hash opens the row (RowDetail and the card table listen) without a reload
      if (window.location.hash === url.hash) window.dispatchEvent(new HashChangeEvent("hashchange"));
      else window.location.hash = url.hash;
      document.getElementById(url.hash.slice(1))?.scrollIntoView({ block: "center" });
      return;
    }
    router.push(href);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (!items.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((shownActive + step + items.length) % items.length);
    } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
      e.preventDefault();
      go(items[shownActive].href);
    }
  };

  const waiting = term.length >= MIN && (busy || found.q !== term);
  const nothing = term.length >= MIN && !waiting && !items.length;
  const listId = `${baseId}-list`;
  const groups = GROUPS.map((g) => ({ g, rows: items.flatMap((it, i) => (it.group === g ? [{ it, i }] : [])) })).filter((x) => x.rows.length);

  return (
    <>
      <button type="button" className={styles.cmdOpen} onClick={() => setOpen(true)} aria-label="Otsi kõikjalt" aria-haspopup="dialog" aria-keyshortcuts={mac ? "Meta+K" : "Control+K"}>
        <Icon name="search" size={17} />
        <span className={styles.cmdOpenText}>Otsi</span>
        <kbd className={styles.kbd}>{mac ? "⌘K" : "Ctrl K"}</kbd>
      </button>

      <dialog
        ref={ref}
        className={styles.cmd}
        aria-label="Otsi kõikjalt"
        onClose={() => setOpen(false)}
        onClick={(e) => {
          if (e.target === e.currentTarget) setOpen(false);
        }}
      >
        <div className={styles.cmdHead}>
          <label className={styles.searchBox} style={{ flex: 1 }}>
            <Icon name="search" />
            <input
              ref={input}
              className="sg-input"
              type="search"
              role="combobox"
              aria-expanded={items.length > 0}
              aria-controls={listId}
              aria-activedescendant={items.length ? optionId(shownActive) : undefined}
              aria-autocomplete="list"
              aria-label="Otsi kõikjalt"
              placeholder="Pakk, kaardi tekst, tellimus, e-post, kood…"
              autoComplete="off"
              spellCheck={false}
              enterKeyHint="go"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKey}
            />
            {waiting ? <span className={styles.searchBusy}>Otsin…</span> : null}
          </label>
          <button type="button" className={styles.cmdClose} onClick={() => setOpen(false)}>
            Sulge
          </button>
        </div>

        <div ref={list} id={listId} role="listbox" aria-label="Tulemused" className={styles.cmdList}>
          {groups.map(({ g, rows }) => (
            <div key={g.kind} role="group" aria-labelledby={`${baseId}-g-${g.kind}`}>
              <div id={`${baseId}-g-${g.kind}`} className={styles.cmdGroup}>
                {g.label}
              </div>
              {rows.map(({ it, i }) => (
                <a
                  key={it.key}
                  id={optionId(i)}
                  data-i={i}
                  role="option"
                  aria-selected={i === shownActive}
                  tabIndex={-1}
                  href={it.href}
                  className={styles.cmdItem}
                  onMouseMove={() => i !== shownActive && setActive(i)}
                  onClick={(e) => {
                    if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return;
                    e.preventDefault();
                    go(it.href);
                  }}
                >
                  <Icon name={g.icon} size={17} />
                  <span className={styles.cmdText}>
                    <b>{it.title}</b>
                    {it.sub ? <small>{it.sub}</small> : null}
                  </span>
                  {i === shownActive ? <kbd className={styles.kbd}>Enter</kbd> : null}
                </a>
              ))}
            </div>
          ))}
        </div>

        <p className={styles.cmdNote} aria-live="polite">
          {found.failed && found.q === term
            ? "Otsing ebaõnnestus. Kontrolli ühendust ja proovi uuesti."
            : nothing
              ? `„${term}“: midagi ei leitud.`
              : term.length < MIN
                ? "Kirjuta vähemalt kaks tähte: otsin pakke, kaarte, artikleid, lehti, tellimusi, kasutajaid, koode ja loojaid."
                : null}
        </p>

        <div className={styles.cmdFoot}>
          <span>
            <kbd className={styles.kbd}>↑</kbd> <kbd className={styles.kbd}>↓</kbd> liigu
          </span>
          <span>
            <kbd className={styles.kbd}>Enter</kbd> ava
          </span>
          <span>
            <kbd className={styles.kbd}>Esc</kbd> sulge
          </span>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              setKeysOpen(true);
            }}
          >
            Kõik kiirklahvid <kbd className={styles.kbd}>?</kbd>
          </button>
        </div>
      </dialog>

      <Dialog
        open={keysOpen}
        onClose={() => setKeysOpen(false)}
        title="Kiirklahvid"
        actions={
          <button type="button" className="sg-btn sg-btn--primary" onClick={() => setKeysOpen(false)}>
            Selge
          </button>
        }
      >
        <KeyList mod={mac ? "⌘" : "Ctrl"} />
      </Dialog>
    </>
  );
}

const KEYS: [string, string, string][] = [
  ["Kõikjal", "{mod}+K", "Otsi kõikjalt"],
  ["Kõikjal", "{mod}+S", "Saada ootel muudatused kohe"],
  ["Kõikjal", "Esc", "Sulge aken või menüü"],
  ["Kõikjal", "?", "See nimekiri"],
  ["Nimekiri", "/", "Nimekirja otsing"],
  ["Järjestatav nimekiri", "Alt+↑, Alt+↓", "Liiguta rida"],
  ["Kaardi lahter", "Enter", "Salvesta ja järgmine rida (viimasel uus kaart)"],
  ["Kaardi lahter", "Shift+Enter", "Reavahetus"],
  ["Kaardi lahter", "Tab, Shift+Tab", "Järgmine või eelmine keel"],
  ["Kaardi rida", "Alt+1 … Alt+5", "Tase"],
  ["Kaardi rida", "Alt+T", "Vaheta tüüpi (Valik / Ülesanne)"],
  ["Kaardi rida", "{mod}+D", "Tee koopia"],
  ["Kaardi rida", "{mod}+Backspace", "Kustuta (saab tagasi võtta)"],
  ["Pärast kustutamist", "{mod}+Z", "Võta tagasi"],
];

function KeyList({ mod }: { mod: string }) {
  const places = [...new Set(KEYS.map(([where]) => where))];
  return (
    <div className={styles.keyList}>
      {places.map((place) => (
        <section key={place}>
          <h3>{place}</h3>
          <dl>
            {KEYS.filter(([where]) => where === place).map(([, keys, does]) => (
              <div key={keys}>
                <dt>
                  <kbd className={styles.kbd}>{keys.replaceAll("{mod}", mod)}</kbd>
                </dt>
                <dd>{does}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
