"use client";

import { createContext, useContext, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { Icon } from "./icons";
import styles from "./admin.module.css";

// One save status for the whole admin (top bar). Every autosave form on the screen reports where it stands here; the
// status shows the worst of them in words. Ctrl/Cmd+S anywhere sends every waiting change at once.

export type SaveKind = "clean" | "dirty" | "saving" | "saved" | "invalid" | "offline" | "failed";

export type SaveEntry = {
  kind: SaveKind;
  /** when the current save started (saving) or ended (saved), ms */
  at: number;
  message?: string;
  /** the session ran out: needs a new sign-in */
  session?: boolean;
  /** failed attempts in a row */
  attempts?: number;
  retry: () => void;
  flush: () => void;
  /** the form, to bring an invalid field into view */
  el: HTMLElement | null;
};

class Hub {
  private entries = new Map<string, SaveEntry>();
  private listeners = new Set<() => void>();
  version = 0;
  lastSaved = 0;
  /** the time of the last change or tick: views compute from this, never from the clock while rendering */
  now = 0;

  set(id: string, entry: SaveEntry) {
    if (entry.kind === "saved") this.lastSaved = entry.at;
    this.entries.set(id, entry);
    this.emit();
  }
  remove(id: string) {
    if (this.entries.delete(id)) this.emit();
  }
  all() {
    return [...this.entries.values()];
  }
  retryAll() {
    for (const e of this.entries.values()) if (e.kind === "failed" || e.kind === "offline") e.retry();
  }
  flushAll() {
    for (const e of this.entries.values()) e.flush();
  }
  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  snapshot = () => this.version;
  /** ms until a time-based state changes its words (a slow save, the "saved" moment), or null */
  nextChange() {
    let wait = Infinity;
    for (const e of this.entries.values()) if (e.kind === "saving") wait = Math.min(wait, e.at + QUIET_MS - this.now);
    if (this.lastSaved) wait = Math.min(wait, this.lastSaved + SAVED_MS - this.now);
    return wait > 0 && wait !== Infinity ? wait : null;
  }
  tick = () => this.emit();
  private emit() {
    this.now = Date.now();
    this.version += 1;
    for (const fn of this.listeners) fn();
  }
}

const HubCtx = createContext<Hub | null>(null);

export function SaveHubProvider({ children }: { children: ReactNode }) {
  const [hub] = useState(() => new Hub());
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        hub.flushAll();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hub]);
  return <HubCtx.Provider value={hub}>{children}</HubCtx.Provider>;
}

export const useSaveHub = () => useContext(HubCtx);

/** How many failures in a row before the status says it plainly (the form keeps retrying anyway). */
const LOUD_AFTER = 4;
/** "Salvestan…" only for a save that takes longer than this; a quick one goes unnoticed. */
const QUIET_MS = 400;
/** "Salvestatud 12:40" stays this long, then "Kõik salvestatud". */
const SAVED_MS = 3000;

type View = { tone: "quiet" | "ok" | "busy" | "off" | "bad"; text: string; icon: "cloud" | "cloudoff" | "alert" | "spin"; action?: "retry" | "login" | "show" };

const timeOf = (ms: number) => new Date(ms).toLocaleTimeString("et-EE", { hour: "2-digit", minute: "2-digit" });

function viewOf(entries: SaveEntry[], lastSaved: number, now: number): View {
  const of = (k: SaveKind) => entries.filter((e) => e.kind === k);
  const session = entries.find((e) => e.kind === "failed" && e.session);
  if (session) return { tone: "bad", text: "Logi uuesti sisse", icon: "alert", action: "login" };
  const failed = of("failed");
  if (failed.some((e) => (e.attempts ?? 0) >= LOUD_AFTER)) return { tone: "bad", text: "Ei salvestunud", icon: "alert", action: "retry" };
  const offline = of("offline");
  if (offline.length) return { tone: "off", text: `Ühenduseta · ${offline.length} ${offline.length === 1 ? "muudatus" : "muudatust"} ootel`, icon: "cloudoff", action: "retry" };
  if (of("invalid").length) return { tone: "bad", text: "Ei salvestatud: paranda punane väli", icon: "alert", action: "show" };
  if (failed.length || of("saving").some((e) => now - e.at > QUIET_MS)) return { tone: "busy", text: "Salvestan…", icon: "spin" };
  if (of("dirty").length || of("saving").length) return { tone: "quiet", text: "Muudetud…", icon: "cloud" };
  if (lastSaved && now - lastSaved < SAVED_MS) return { tone: "ok", text: `Salvestatud ${timeOf(lastSaved)}`, icon: "cloud" };
  return { tone: "quiet", text: "Kõik salvestatud", icon: "cloud" };
}

function useSaveView() {
  const hub = useSaveHub();
  const version = useSyncExternalStore(hub?.subscribe ?? noopSubscribe, hub?.snapshot ?? zero, zero);
  // wake up when a time-based state runs out (a slow save becomes "Salvestan…", "Salvestatud" becomes "Kõik salvestatud")
  useEffect(() => {
    const wait = hub?.nextChange();
    if (!hub || wait == null) return;
    const t = setTimeout(hub.tick, wait + 20);
    return () => clearTimeout(t);
  }, [hub, version]);
  const entries = hub?.all() ?? [];
  return { hub, entries, view: viewOf(entries, hub?.lastSaved ?? 0, hub?.now ?? 0) };
}
const noopSubscribe = () => () => {};
const zero = () => 0;

/** The status in the top bar: words on a wide screen, an icon on a phone (the words are its label). */
export function SaveStatus() {
  const { hub, entries, view } = useSaveView();
  const showInvalid = () => {
    const form = entries.find((e) => e.kind === "invalid")?.el;
    const field = form?.querySelector<HTMLElement>("[aria-invalid='true']:not([hidden])");
    field?.scrollIntoView({ block: "center", behavior: "smooth" });
    field?.focus({ preventScroll: true });
  };
  return (
    <span className={styles.save} data-tone={view.tone} role={view.tone === "bad" ? "alert" : "status"} aria-live="polite">
      {view.icon === "spin" ? <span className={styles.spin} aria-hidden="true" /> : <Icon key={view.icon} name={view.icon} size={17} />}
      <span key={view.text} className={styles.saveText}>
        {view.text}
      </span>
      {view.action === "retry" ? (
        <button type="button" onClick={() => hub?.retryAll()}>
          Proovi uuesti
        </button>
      ) : view.action === "login" ? (
        <a href="/et/login?next=/admin" target="_blank" rel="noreferrer">
          Ava sisselogimine ↗
        </a>
      ) : view.action === "show" ? (
        <button type="button" onClick={showInvalid}>
          Näita
        </button>
      ) : null}
    </span>
  );
}

/** Under the top bar while changes wait for a connection, or a save keeps failing. */
export function SaveBanner() {
  const { hub, entries, view } = useSaveView();
  if (view.tone !== "off" && view.tone !== "bad") return null;
  if (view.action === "show") return null;
  const waiting = entries.filter((e) => e.kind === "offline" || e.kind === "failed").length;
  const text =
    view.action === "login"
      ? "Sessioon on aegunud. Logi uues vahelehes uuesti sisse: muudatused on selles aknas alles ja salvestuvad pärast seda (vajuta „Proovi uuesti“)."
      : view.tone === "off"
        ? `Ühendus puudub. Võid edasi kirjutada: ${waiting} ${waiting === 1 ? "muudatus on" : "muudatust on"} selles seadmes alles ja salvestuvad, kui ühendus taastub.`
        : "Muudatusi ei õnnestunud salvestada. Need on selles aknas alles; proovin edasi.";
  return (
    <div className={styles.banner} data-tone={view.tone} role="alert">
      <Icon name={view.tone === "off" ? "cloudoff" : "alert"} />
      <span>{text}</span>
      <button type="button" className={styles.bannerBtn} onClick={() => hub?.retryAll()}>
        Proovi uuesti
      </button>
    </div>
  );
}
