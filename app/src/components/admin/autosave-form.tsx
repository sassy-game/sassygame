"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import { AUTOSAVE_FIELD, SIGNED_OUT, type ActionResult, type FormAction } from "./action-result";
import { FormCtx, FormLangSwitch } from "./form-context";
import { useSaveHub, type SaveKind } from "./save-hub";
import { dropUnsaved, fillForm, formEntries, formSignature, keepUnsaved, mergeEntries, readUnsaved, sameEntries, type Unsaved } from "./unsaved-store";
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
// Changes that could not be sent, or that the server refused, are also kept on this device (unsaved-store.ts): the form
// offers them back next time. What is typed while that offer stands is never overwritten by it.
// A submit button with a name (e.g. the legal pages' "material change") sends a normal, explicit save; if it has to be
// sent again, it goes as that button again.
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
  | { kind: "invalid"; message: string; field: boolean }
  | { kind: "offline" }
  | { kind: "failed"; message: string; session?: boolean };

/** The named button an explicit save was made with. */
type Press = { name: string; value: string };

/** The form's data as an autosave sends it, or with the button it was pressed by. */
function dataOf(form: HTMLFormElement, press: Press | null) {
  const fd = new FormData(form);
  if (press) fd.set(press.name, press.value);
  else fd.set(AUTOSAVE_FIELD, "1");
  return fd;
}

const isRedirect = (e: unknown) =>
  !!e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");

/** Brings the first wrong field, or the message that says what is wrong, into view. */
export function showProblem(root: HTMLElement) {
  const seen = (el: HTMLElement) => el.getClientRects().length > 0;
  for (const fold of root.querySelectorAll<HTMLDetailsElement>("details:not([open])")) if (fold.querySelector("[aria-invalid='true']")) fold.open = true;
  const field = [...root.querySelectorAll<HTMLElement>("[aria-invalid='true']")].find(seen);
  const target = field ?? [...root.querySelectorAll<HTMLElement>(`.${styles.fieldError}`)].find(seen);
  target?.scrollIntoView({ block: "center", behavior: "smooth" });
  field?.focus({ preventScroll: true });
}

export function AutosaveForm({
  action,
  children,
  langSwitch = false,
  extra,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  langSwitch?: boolean;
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
  /** the server refused what the form holds now: nothing to send again, but it is saved nowhere */
  const refused = useRef(false);
  /** signed out meanwhile: tried again when the person comes back to this window */
  const signedOut = useRef(false);
  /** a named button pressed and not carried out yet */
  const wanted = useRef<Press | null>(null);
  const running = useRef<Promise<ActionResult> | null>(null);
  /** the form has left the screen */
  const gone = useRef(false);
  /** the draft from an earlier visit while it is offered back, and the names typed over since */
  const earlier = useRef<Unsaved | null>(null);
  const edited = useRef(new Set<string>());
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
  const sendRef = useRef<(press?: Press | null) => Promise<void>>(async () => {});

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  /** Keeps the form's current values on this device; an earlier draft still offered back stays in it, but for what was typed since. */
  const keep = useCallback((form: HTMLFormElement | null) => {
    if (!form || !store.current) return;
    const now = formEntries(form, NOT_KEPT);
    keepUnsaved(store.current.key, { at: Date.now(), sig: store.current.sig, entries: earlier.current ? mergeEntries(earlier.current.entries, now, edited.current) : now });
  }, []);
  /** Everything typed here has reached the server: only an earlier draft nobody has decided about is left on the device. */
  const clearStore = useCallback(() => {
    if (!store.current) return;
    if (earlier.current) keepUnsaved(store.current.key, earlier.current);
    else dropUnsaved(store.current.key);
  }, []);

  const send = useCallback(
    async (press?: Press | null) => {
      const form = formRef.current;
      if (!form) return;
      if (press) wanted.current = press;
      if (busy.current) {
        // The running save will see `dirty` when it ends and go again.
        if (press) dirty.current = true;
        return;
      }
      const explicit = wanted.current;
      if (!dirty.current && !explicit) return;
      clearTimer();
      wanted.current = null;
      dirty.current = false;
      busy.current = true;
      carried.current = touched.current;
      touched.current = new Set();
      setSave({ kind: "saving", at: Date.now() });

      let result: ActionResult | null = null;
      let problem: Save | null = null;
      try {
        running.current = actionRef.current(dataOf(form, explicit));
        result = await running.current;
        if (!result.ok && result.session) problem = { kind: "failed", session: true, message: SIGNED_OUT };
        else if (!result.ok && result.retry) problem = { kind: "failed", message: "Salvestamine ebaõnnestus." };
      } catch (e) {
        problem = isRedirect(e)
          ? { kind: "failed", session: true, message: SIGNED_OUT }
          : navigator.onLine
            ? { kind: "failed", message: "Salvestamine ebaõnnestus." }
            : { kind: "offline" };
      }
      // left the page meanwhile: the way out (below) sees to what is still waiting
      if (gone.current) return;
      busy.current = false;
      const sent = carried.current;
      carried.current = new Set();

      if (problem) {
        for (const f of sent) touched.current.add(f);
        // Nothing was saved: keep the changes waiting and try again (not after a lost session: that needs the person).
        dirty.current = true;
        wanted.current ??= explicit;
        failedRef.current = true;
        signedOut.current = problem.kind === "failed" && !!problem.session;
        attempts.current += 1;
        setSave(problem);
        keep(form);
        if (!signedOut.current) {
          const wait = RETRY_MS[Math.min(attempts.current - 1, RETRY_MS.length - 1)];
          timer.current = setTimeout(() => void sendRef.current(), wait);
        }
        return;
      }

      attempts.current = 0;
      failedRef.current = false;
      signedOut.current = false;
      const res = result!;
      refused.current = !res.ok;
      setErrors(res.ok ? {} : (res.errors ?? {}));
      if (res.ok) {
        savedSinceRefresh.current = true;
        // the server now has this form's parts too (a letter's part added or taken out): a draft is offered to a form like it
        if (store.current) store.current.sig = formSignature(form, NOT_KEPT);
        if (!dirty.current) clearStore();
        if (explicit || refreshAfter.current) router.refresh();
        refreshAfter.current = false;
        setSave(dirty.current ? { kind: "dirty" } : { kind: "saved", at: Date.now() });
        // a field typed on while this save ran waits for its own save
        tickSaved([...sent].filter((f) => !touched.current.has(f)));
      } else {
        for (const f of sent) touched.current.add(f);
        keep(form);
        const fieldCount = Object.keys(res.errors ?? {}).filter((k) => k !== "_").length;
        setSave({ kind: "invalid", message: res.errors?._ ?? (fieldCount ? "Ei salvestatud: paranda punaselt märgitud väli." : "Ei salvestatud."), field: fieldCount > 0 });
      }
      // Typed on while this save was running: send that too.
      if (dirty.current) {
        clearTimer();
        timer.current = setTimeout(() => void sendRef.current(), 300);
      }
    },
    [router, keep, clearStore],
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
    if (!found) return;
    // it did reach the server after all
    if (sameEntries(found.entries, formEntries(form, NOT_KEPT))) return dropUnsaved(key);
    earlier.current = found;
    setKept(found);
  }, [id]);

  const restore = () => {
    const form = formRef.current;
    if (!form || !kept) return;
    // what was typed since the page opened is newer than the draft: it stays
    fillForm(form, kept.entries, edited.current);
    earlier.current = null;
    setKept(null);
    // the fields now hold the kept values; parts that keep their own state catch up after the save
    refreshAfter.current = true;
    dirty.current = true;
    attempts.current = 0;
    void send();
  };
  const discard = () => {
    earlier.current = null;
    clearStore();
    // what is typed here and not saved yet goes on being kept
    if (dirty.current || failedRef.current || refused.current) keep(formRef.current);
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
      field: save.kind === "invalid" ? save.field : undefined,
      attempts: attempts.current,
      retry: () => {
        attempts.current = 0;
        dirty.current = true;
        clearTimer();
        void sendRef.current();
      },
      flush: () => {
        if (dirty.current) void sendRef.current();
      },
      show: () => {
        const form = formRef.current;
        if (!form) return;
        // the wrong text may be in a language that is not on the screen
        const hidden = LOCALES.find((l) => Object.keys(errors).some((k) => k.endsWith(`.${l}`)));
        if (hidden) {
          setLang(hidden);
          setLangVersion((v) => v + 1);
        }
        requestAnimationFrame(() => showProblem(form));
      },
    });
  }, [hub, hubId, save, errors]);
  useEffect(() => () => hub?.remove(hubId), [hub, hubId]);

  const changed = useCallback(
    (target: EventTarget | null) => {
      const el = target instanceof HTMLElement ? target : null;
      if (el?.closest("[data-autosave='off']")) return;
      dirty.current = true;
      const field = el?.closest<HTMLElement>(FIELD);
      if (field && formRef.current?.contains(field)) touched.current.add(field);
      if (el) for (const x of el.matches("[name]") ? [el] : el.querySelectorAll("[name]")) edited.current.add(x.getAttribute("name")!);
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
    };
  }, [changed, send, refreshSoon]);

  // The form is going away (a link was followed, an editor closed). Whatever the server has not confirmed is kept on the
  // device first; a change still waiting is then sent, after the save that is already on its way.
  useEffect(() => {
    const form = formRef.current;
    gone.current = false;
    return () => {
      gone.current = true;
      if (!form) return;
      clearTimer();
      const press = wanted.current;
      const waiting = dirty.current || !!press;
      if (waiting || busy.current || refused.current) keep(form);
      const settle = (r: ActionResult) => {
        if (r.ok) clearStore();
      };
      if (waiting) {
        const fd = dataOf(form, press);
        const go = () => actionRef.current(fd).then(settle, () => {});
        if (busy.current && running.current) void running.current.then(go, go);
        else void go();
      } else if (busy.current) void running.current?.then(settle, () => {});
    };
  }, [keep, clearStore]);

  useEffect(() => {
    const onOnline = () => {
      if (dirty.current) {
        attempts.current = 0;
        void send();
      }
    };
    const onHide = () => {
      if (document.visibilityState !== "hidden") {
        // back from signing in again in another window
        if (signedOut.current) void send();
        return;
      }
      // a save on its way may not live through a phone putting the page away
      if (dirty.current || busy.current || refused.current) keep(formRef.current);
      if (!signedOut.current) void send();
    };
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!dirty.current && !busy.current && !failedRef.current && !refused.current) return;
      keep(formRef.current);
      e.preventDefault();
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
          const named = submitter instanceof HTMLButtonElement && submitter.name ? { name: submitter.name, value: submitter.value } : null;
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
        {/* edits save themselves, so this is never the button to look for: it stands at the end, not over the text */}
        {extra ? <div className={`${styles.formBar} ${styles.formBarInline}`}>{extra}</div> : null}
      </form>
    </FormCtx.Provider>
  );
}
