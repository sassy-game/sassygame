"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { AUTOSAVE_FIELD, type ActionResult, type FormAction } from "./action-result";
import { FormCtx, FormLangSwitch } from "./form-context";
import styles from "./admin.module.css";

// A form that saves itself. Every change is sent to the server action a moment after the typing stops (DEBOUNCE_MS), when
// the focus leaves a field, on Ctrl/Cmd+S and on Enter; the bar at the bottom always says where things stand. Fields marked
// [data-save="blur"] (a slug, which changes an address) are sent only when the focus leaves them.
//
// An autosave carries AUTOSAVE_FIELD, so the action does not render the page again: the fields are the truth while the
// form has the focus. When the focus leaves the form after a save, the page is refreshed once (titles, lists, badges).
// A failed connection is retried by itself (and when the browser is back online); leaving the page with unsaved changes
// asks first. A submit button with a name (e.g. the legal pages' "material change") sends a normal, explicit save.
//
// Components that change the form without an input event (a cover upload, adding or moving a step) call
// markFormChanged(element) from ./form-change.

const DEBOUNCE_MS = 900;
const RETRY_MS = [2000, 5000, 10000, 20000];

type Save =
  | { kind: "clean" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; at: Date }
  | { kind: "invalid"; message: string }
  | { kind: "offline" }
  | { kind: "failed"; message: string; session?: boolean };

const timeOf = (d: Date) => d.toLocaleTimeString("et-EE", { hour: "2-digit", minute: "2-digit" });

const isRedirect = (e: unknown) =>
  !!e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");

export function AutosaveForm({
  action,
  children,
  langSwitch = false,
  inlineBar = false,
  extra,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  langSwitch?: boolean;
  inlineBar?: boolean;
  extra?: ReactNode;
  id?: string;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [save, setSave] = useState<Save>({ kind: "clean" });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [lang, setLang] = useState<Locale>("et");
  const [langVersion, setLangVersion] = useState(0);

  // Refs, not state: the timers and event handlers must always see the latest values.
  const dirty = useRef(false);
  const busy = useRef(false);
  const failedRef = useRef(false);
  const attempts = useRef(0);
  const savedSinceRefresh = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionRef = useRef(action);
  useEffect(() => {
    actionRef.current = action;
  }, [action]);
  // timers call the latest `send` through this ref (send cannot name itself inside its own useCallback)
  const sendRef = useRef<(submitter?: HTMLButtonElement | null) => Promise<void>>(async () => {});

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  const send = useCallback(async (submitter?: HTMLButtonElement | null) => {
    const form = formRef.current;
    if (!form) return;
    const explicit = !!submitter;
    if (busy.current) {
      // The running save will see `dirty` when it ends and go again.
      if (explicit) dirty.current = true;
      return;
    }
    if (!dirty.current && !explicit) return;
    clearTimer();
    dirty.current = false;
    busy.current = true;
    setSave({ kind: "saving" });
    const fd = new FormData(form, submitter ?? null);
    if (!explicit) fd.set(AUTOSAVE_FIELD, "1");

    let result: ActionResult | null = null;
    let problem: Save | null = null;
    try {
      result = await actionRef.current(fd);
    } catch (e) {
      problem = isRedirect(e)
        ? { kind: "failed", session: true, message: "Sessioon on aegunud. Logi uues vahelehes uuesti sisse ja vajuta „Proovi uuesti“." }
        : navigator.onLine
          ? { kind: "failed", message: "Salvestamine ebaõnnestus. Proovin uuesti…" }
          : { kind: "offline" };
    }
    busy.current = false;

    if (problem) {
      // Nothing was saved: keep the changes waiting and try again (not after a lost session: that needs the person).
      dirty.current = true;
      failedRef.current = true;
      setSave(problem);
      if (!(problem.kind === "failed" && problem.session)) {
        const wait = RETRY_MS[Math.min(attempts.current, RETRY_MS.length - 1)];
        attempts.current += 1;
        timer.current = setTimeout(() => void sendRef.current(), wait);
      }
      return;
    }

    attempts.current = 0;
    failedRef.current = false;
    const res = result!;
    setErrors(res.ok ? {} : (res.errors ?? {}));
    if (res.ok) {
      savedSinceRefresh.current = true;
      if (explicit) router.refresh();
      setSave(dirty.current ? { kind: "dirty" } : { kind: "saved", at: new Date() });
    } else {
      const fieldCount = Object.keys(res.errors ?? {}).filter((k) => k !== "_").length;
      setSave({ kind: "invalid", message: res.errors?._ ?? (fieldCount ? "Ei salvestatud: paranda punaselt märgitud väli." : "Ei salvestatud.") });
    }
    // Typed on while this save was running: send that too.
    if (dirty.current) {
      clearTimer();
      timer.current = setTimeout(() => void sendRef.current(), 300);
    }
  }, [router]);
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  const changed = useCallback(
    (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      if (el?.closest("[data-autosave='off']")) return;
      dirty.current = true;
      setSave((s) => (s.kind === "saving" ? s : { kind: "dirty" }));
      clearTimer();
      if (el?.closest("[data-save='blur']")) return;
      timer.current = setTimeout(() => void send(), DEBOUNCE_MS);
    },
    [send],
  );

  // Refresh the page once the person has left the form (after at least one save), so headings and lists catch up.
  const refreshSoon = useCallback(() => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current);
    refreshTimer.current = setTimeout(() => {
      const form = formRef.current;
      if (!savedSinceRefresh.current || dirty.current || busy.current) return;
      if (form && form.contains(document.activeElement)) return;
      savedSinceRefresh.current = false;
      router.refresh();
    }, 700);
  }, [router]);

  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const onChange = (e: Event) => changed(e.target);
    const onFocusOut = (e: FocusEvent) => {
      if (dirty.current) void send();
      const next = e.relatedTarget as Node | null;
      if (!next || !form.contains(next)) refreshSoon();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        dirty.current = true;
        void send();
      }
    };
    form.addEventListener("input", onChange);
    form.addEventListener("change", onChange);
    form.addEventListener("sg:changed", onChange);
    form.addEventListener("focusout", onFocusOut);
    form.addEventListener("keydown", onKey);
    return () => {
      form.removeEventListener("input", onChange);
      form.removeEventListener("change", onChange);
      form.removeEventListener("sg:changed", onChange);
      form.removeEventListener("focusout", onFocusOut);
      form.removeEventListener("keydown", onKey);
    };
  }, [changed, send, refreshSoon]);

  useEffect(() => {
    const onOnline = () => {
      if (dirty.current) void send();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden" && dirty.current) void send();
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty.current || busy.current || failedRef.current) e.preventDefault();
    };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onLeave);
    return () => {
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onLeave);
      clearTimer();
      if (refreshTimer.current) clearTimeout(refreshTimer.current);
    };
  }, [send]);

  const status = (() => {
    switch (save.kind) {
      case "clean":
        return { tone: "quiet", text: "Muudatused salvestuvad ise." };
      case "dirty":
        return { tone: "quiet", text: "Muudetud…" };
      case "saving":
        return { tone: "quiet", text: "Salvestan…" };
      case "saved":
        return { tone: "ok", text: `Salvestatud ${timeOf(save.at)}` };
      case "invalid":
        return { tone: "bad", text: save.message };
      case "offline":
        return { tone: "bad", text: "Võrguühendus puudub. Salvestan, kui ühendus on tagasi." };
      case "failed":
        return { tone: "bad", text: save.message };
    }
  })();

  return (
    <FormCtx.Provider value={{ errors, lang, langVersion, pending: save.kind === "saving" }}>
      <form
        id={id}
        ref={formRef}
        className={styles.form}
        noValidate
        data-autosave-state={save.kind}
        onSubmit={(e) => {
          // Enter in a field, or a named button (an explicit save such as "material change")
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          const named = submitter instanceof HTMLButtonElement && submitter.name ? submitter : null;
          if (!named) dirty.current = true;
          void send(named);
        }}
      >
        {langSwitch ? (
          <FormLangSwitch
            lang={lang}
            onChange={(l) => {
              setLang(l);
              setLangVersion((v) => v + 1);
            }}
          />
        ) : null}
        {children}
        <div className={`${styles.formBar} ${inlineBar ? styles.formBarInline : ""}`}>
          {extra}
          <span role="status" aria-live="polite" className={styles.saveStatus} data-tone={status.tone} data-kind={save.kind}>
            <span className={styles.saveDot} aria-hidden="true" />
            {status.text}
          </span>
          {save.kind === "failed" || save.kind === "offline" ? (
            <>
              <button
                type="button"
                className="sg-btn sg-btn--ghost sg-btn--sm"
                onClick={() => {
                  attempts.current = 0;
                  dirty.current = true;
                  void send();
                }}
              >
                Proovi uuesti
              </button>
              {save.kind === "failed" && save.session ? (
                <a className="sg-btn sg-btn--text" href="/et/login?next=/admin" target="_blank" rel="noreferrer">
                  Logi sisse ↗
                </a>
              ) : null}
            </>
          ) : null}
        </div>
      </form>
    </FormCtx.Provider>
  );
}
