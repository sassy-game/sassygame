"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import { AUTOSAVE_FIELD, type ActionResult, type FormAction } from "./action-result";
import { FormCtx, FormLangSwitch } from "./form-context";
import { useSaveHub, type SaveKind } from "./save-hub";
import { dropUnsaved, fillForm, formEntries, formSignature, keepUnsaved, readUnsaved, type Unsaved } from "./unsaved-store";
import styles from "./admin.module.css";

// A form that saves itself. Every change is sent to the server action a moment after the typing stops (DEBOUNCE_MS), when
// the focus leaves a field and on Enter; Ctrl/Cmd+S anywhere sends every waiting change. Where things stand is shown once
// for the whole admin, in the top bar (save-hub.tsx); a field the server refused is marked under itself. Fields marked
// [data-save="blur"] (a slug, which changes an address) are sent only when the focus leaves them.
//
// An autosave carries AUTOSAVE_FIELD, so the action does not render the page again: the fields are the truth while the
// form has the focus. When the focus leaves the form after a save, the page is refreshed once (titles, lists, badges).
// A failed connection is retried by itself (and when the browser is back online); leaving the page with unsaved changes
// asks first, and a form that goes away with a change still waiting (a link was followed) sends it on its way out.
// Changes that could not be sent are also kept on this device (unsaved-store.ts): the form offers them back next time.
// A submit button with a name (e.g. the legal pages' "material change") sends a normal, explicit save.
//
// Components that change the form without an input event (a cover upload, adding or moving a step) call
// markFormChanged(element) from ./form-change.

const DEBOUNCE_MS = 800;
const NOT_KEPT = [AUTOSAVE_FIELD];
const KEPT_AT = new Intl.DateTimeFormat("et-EE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
const RETRY_MS = [2000, 5000, 10000, 20000];
/** What counts as one field for the "Salvestatud" tick next to its label. */
const FIELD = ".sg-field, fieldset";
/** How long a field's own "Salvestatud" tick stays. */
const TICK_MS = 2400;

/** Shows a short "Salvestatud" by each field whose change just reached the server (CSS draws it from data-saved). */
function tickSaved(fields: Iterable<HTMLElement>) {
  for (const f of fields) {
    if (!f.isConnected) continue;
    const prev = ticks.get(f);
    if (prev) clearTimeout(prev);
    f.dataset.saved = "";
    ticks.set(
      f,
      setTimeout(() => {
        delete f.dataset.saved;
        ticks.delete(f);
      }, TICK_MS),
    );
  }
}
const ticks = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

type Save =
  | { kind: "clean" }
  | { kind: "dirty" }
  | { kind: "saving"; at: number }
  | { kind: "saved"; at: number }
  | { kind: "invalid"; message: string }
  | { kind: "offline" }
  | { kind: "failed"; message: string; session?: boolean };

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
  const hub = useSaveHub();
  const hubId = useId();
  /** changes kept on this device from an earlier visit, offered back */
  const [kept, setKept] = useState<Unsaved | null>(null);

  // Refs, not state: the timers and event handlers must always see the latest values.
  const dirty = useRef(false);
  const busy = useRef(false);
  const failedRef = useRef(false);
  const attempts = useRef(0);
  const savedSinceRefresh = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const refreshAfter = useRef(false);
  const store = useRef<{ key: string; sig: string } | null>(null);
  /** fields changed since the last save started, and the ones the running save carries */
  const touched = useRef(new Set<HTMLElement>());
  const carried = useRef(new Set<HTMLElement>());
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

  /** Keeps the form's current values on this device (nothing could be sent). */
  const keep = useCallback(() => {
    const form = formRef.current;
    if (form && store.current) keepUnsaved(store.current.key, { at: Date.now(), sig: store.current.sig, entries: formEntries(form, NOT_KEPT) });
  }, []);

  const send = useCallback(
    async (submitter?: HTMLButtonElement | null) => {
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
      carried.current = touched.current;
      touched.current = new Set();
      setSave({ kind: "saving", at: Date.now() });
      const fd = new FormData(form, submitter ?? null);
      if (!explicit) fd.set(AUTOSAVE_FIELD, "1");

      let result: ActionResult | null = null;
      let problem: Save | null = null;
      try {
        result = await actionRef.current(fd);
      } catch (e) {
        problem = isRedirect(e)
          ? { kind: "failed", session: true, message: "Sessioon on aegunud." }
          : navigator.onLine
            ? { kind: "failed", message: "Salvestamine ebaõnnestus." }
            : { kind: "offline" };
      }
      busy.current = false;
      const sent = carried.current;
      carried.current = new Set();

      if (problem) {
        for (const f of sent) touched.current.add(f);
        // Nothing was saved: keep the changes waiting and try again (not after a lost session: that needs the person).
        dirty.current = true;
        failedRef.current = true;
        attempts.current += 1;
        setSave(problem);
        keep();
        if (!(problem.kind === "failed" && problem.session)) {
          const wait = RETRY_MS[Math.min(attempts.current - 1, RETRY_MS.length - 1)];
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
        if (!dirty.current && store.current) dropUnsaved(store.current.key);
        if (explicit || refreshAfter.current) router.refresh();
        refreshAfter.current = false;
        setSave(dirty.current ? { kind: "dirty" } : { kind: "saved", at: Date.now() });
        // a field typed on while this save ran waits for its own save
        tickSaved([...sent].filter((f) => !touched.current.has(f)));
      } else {
        for (const f of sent) touched.current.add(f);
        const fieldCount = Object.keys(res.errors ?? {}).filter((k) => k !== "_").length;
        setSave({ kind: "invalid", message: res.errors?._ ?? (fieldCount ? "Ei salvestatud: paranda punaselt märgitud väli." : "Ei salvestatud.") });
      }
      // Typed on while this save was running: send that too.
      if (dirty.current) {
        clearTimer();
        timer.current = setTimeout(() => void sendRef.current(), 300);
      }
    },
    [router, keep],
  );
  useEffect(() => {
    sendRef.current = send;
  }, [send]);

  // Where this form's changes are kept on the device: the page, the row it sits in, its place there. Changes kept from
  // an earlier visit are offered back (the record may have changed since, so the person decides).
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;
    const rowOf = (f: Element) => f.closest<HTMLElement>(`.${styles.rowItem}[id]`);
    const scope = rowOf(form);
    const siblings = [...(scope ?? document).querySelectorAll<HTMLFormElement>("form[data-autosave-state]")].filter((f) => rowOf(f) === scope);
    const key = `${window.location.pathname}|${id ?? `${scope?.id ?? ""}|${siblings.indexOf(form)}`}`;
    store.current = { key, sig: formSignature(form, NOT_KEPT) };
    const found = readUnsaved(key, store.current.sig);
    if (found) setKept(found);
  }, [id]);

  const restore = () => {
    const form = formRef.current;
    if (!form || !kept) return;
    fillForm(form, kept.entries);
    setKept(null);
    // the fields now hold the kept values; parts that keep their own state catch up after the save
    refreshAfter.current = true;
    dirty.current = true;
    attempts.current = 0;
    void send();
  };
  const discard = () => {
    if (store.current) dropUnsaved(store.current.key);
    setKept(null);
  };

  // Tell the admin's one status where this form stands.
  useEffect(() => {
    if (!hub) return;
    hub.set(hubId, {
      kind: save.kind as SaveKind,
      at: save.kind === "saving" || save.kind === "saved" ? save.at : 0,
      message: "message" in save ? save.message : undefined,
      session: save.kind === "failed" ? save.session : undefined,
      attempts: attempts.current,
      el: formRef.current,
      retry: () => {
        attempts.current = 0;
        dirty.current = true;
        clearTimer();
        void sendRef.current();
      },
      flush: () => {
        if (dirty.current) void sendRef.current();
      },
    });
  }, [hub, hubId, save]);
  useEffect(() => () => hub?.remove(hubId), [hub, hubId]);

  const changed = useCallback(
    (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      if (el?.closest("[data-autosave='off']")) return;
      dirty.current = true;
      const field = el?.closest<HTMLElement>(FIELD);
      if (field && formRef.current?.contains(field)) touched.current.add(field);
      setSave((s) => (s.kind === "saving" || s.kind === "offline" || s.kind === "failed" ? s : { kind: "dirty" }));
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
    form.addEventListener("input", onChange);
    form.addEventListener("change", onChange);
    form.addEventListener("sg:changed", onChange);
    form.addEventListener("focusout", onFocusOut);
    return () => {
      form.removeEventListener("input", onChange);
      form.removeEventListener("change", onChange);
      form.removeEventListener("sg:changed", onChange);
      form.removeEventListener("focusout", onFocusOut);
      // The form is going away (a link was followed, an editor closed) with a change still waiting: send it now.
      if (dirty.current && !busy.current) {
        dirty.current = false;
        clearTimer();
        keep();
        const fd = new FormData(form);
        fd.set(AUTOSAVE_FIELD, "1");
        const where = store.current?.key;
        void actionRef.current(fd).then(
          (r) => r.ok && where && dropUnsaved(where),
          () => {},
        );
      }
    };
  }, [changed, send, refreshSoon, keep]);

  useEffect(() => {
    const onOnline = () => {
      if (dirty.current) {
        attempts.current = 0;
        void send();
      }
    };
    const onHide = () => {
      if (document.visibilityState !== "hidden" || !dirty.current) return;
      keep();
      void send();
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (dirty.current || failedRef.current) keep();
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
  }, [send, keep]);

  const formError = save.kind === "invalid" && errors._ ? errors._ : null;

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
        {kept ? (
          <div className={styles.kept} role="status">
            <span>Selles seadmes on muudatused, mis ei jõudnud salvestuda ({KEPT_AT.format(kept.at)}).</span>
            <button type="button" className="sg-btn sg-btn--primary sg-btn--sm" onClick={restore}>
              Taasta ja salvesta
            </button>
            <button type="button" className="sg-btn sg-btn--ghost sg-btn--sm" onClick={discard}>
              Loobu
            </button>
          </div>
        ) : null}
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
        {formError ? (
          <p className={styles.fieldError} role="alert">
            {formError}
          </p>
        ) : null}
        {extra ? <div className={`${styles.formBar} ${inlineBar ? styles.formBarInline : ""}`}>{extra}</div> : null}
      </form>
    </FormCtx.Provider>
  );
}
