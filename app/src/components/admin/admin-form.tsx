"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { LOCALES, type Locale } from "@/i18n/config";
import type { ActionResult, FormAction } from "./action-result";
import styles from "./admin.module.css";

// The admin's forms. An AdminForm sends its fields to a server action and shows what came back: a note next to the
// button, and each field's own message under it (fields.tsx reads them from the context). The submit is handled here
// (not by <form action>), so React does not empty the fields after a save, and a failed save keeps what was typed.
// `reset`: after a successful save the fields start over and the first [data-autofocus] field gets the focus (fast
// entry of cards). `langSwitch`: one switch moves every translatable field of the form to ET, EN or RU.

type FormCtx = { errors: Record<string, string>; lang: Locale; langVersion: number; pending: boolean };
const Ctx = createContext<FormCtx>({ errors: {}, lang: "et", langVersion: 0, pending: false });
export const useAdminForm = () => useContext(Ctx);

type State = { result: ActionResult | null; saved: number };

export function AdminForm({
  action,
  children,
  submitLabel = "Salvesta",
  reset = false,
  langSwitch = false,
  inlineBar = false,
  extra,
  id,
}: {
  action: FormAction;
  children: ReactNode;
  submitLabel?: string;
  reset?: boolean;
  langSwitch?: boolean;
  /** The bar sits right under the fields instead of sticking to the bottom of the screen (small forms). */
  inlineBar?: boolean;
  /** More buttons or links in the bar. */
  extra?: ReactNode;
  id?: string;
}) {
  const [state, dispatch, pending] = useActionState<State, FormData>(
    async (prev, fd) => {
      let result: ActionResult;
      try {
        result = await action(fd);
      } catch (e) {
        // a redirect is not an error: let React and Next handle it
        if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
        result = { ok: false, errors: { _: "Ühendus katkes või sessioon aegus. Laadi leht uuesti." } };
      }
      return { result, saved: prev.saved + (result?.ok ? 1 : 0) };
    },
    { result: null, saved: 0 },
  );
  const [lang, setLang] = useState<Locale>("et");
  const [langVersion, setLangVersion] = useState(0);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!reset || state.saved === 0) return;
    formRef.current?.querySelector<HTMLElement>("[data-autofocus] textarea, [data-autofocus] input, textarea[data-autofocus], input[data-autofocus]")?.focus();
  }, [reset, state.saved]);

  // a failed save: bring the first marked field into view (it may be far above the button)
  useEffect(() => {
    if (state.result?.ok !== false) return;
    const form = formRef.current;
    const field = form?.querySelector<HTMLElement>("[aria-invalid='true']:not([hidden])");
    const message = form?.querySelector<HTMLElement>(`.${styles.fieldError}`);
    const target = field ?? message;
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: "smooth" });
    field?.focus({ preventScroll: true });
  }, [state.result]);

  const errors = state.result?.ok === false ? (state.result.errors ?? {}) : {};
  const fieldErrors = Object.keys(errors).filter((k) => k !== "_").length;
  const note = state.result?.ok ? state.result.message : (errors._ ?? (fieldErrors ? "Ei salvestatud: vaata punaselt märgitud välju." : null));

  return (
    <Ctx.Provider value={{ errors, lang, langVersion, pending }}>
      <form
        id={id}
        ref={formRef}
        className={styles.form}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const submitter = (e.nativeEvent as SubmitEvent).submitter;
          const fd = new FormData(e.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
          startTransition(() => dispatch(fd));
        }}
      >
        {langSwitch ? (
          <div className={styles.labelRow} style={{ marginBottom: "0.6rem", justifyContent: "flex-end" }}>
            <span className={styles.langSwitch}>
              Tõlked:
              <span className={styles.tabs} role="tablist" aria-label="Kõigi väljade keel">
                {LOCALES.map((l) => (
                  <button
                    key={l}
                    type="button"
                    role="tab"
                    className={styles.tab}
                    aria-selected={lang === l}
                    onClick={() => {
                      setLang(l);
                      setLangVersion((v) => v + 1);
                    }}
                  >
                    {l.toUpperCase()}
                  </button>
                ))}
              </span>
            </span>
          </div>
        ) : null}
        {/* a new key after each successful save with `reset`: every field (and its own state) starts over */}
        <div key={reset ? state.saved : 0}>{children}</div>
        <div className={`${styles.formBar} ${inlineBar ? styles.formBarInline : ""}`}>
          <button type="submit" className="sg-btn sg-btn--primary" disabled={pending}>
            {pending ? "Salvestan…" : submitLabel}
          </button>
          {extra}
          <span role="status" aria-live="polite" className={styles.status} data-tone={state.result?.ok ? "ok" : "bad"}>
            {pending ? "" : note}
          </span>
        </div>
      </form>
    </Ctx.Provider>
  );
}

/**
 * One button that runs a server action (move, delete, give, take): optional confirmation, its error next to it.
 * The action's ids are bound on the server.
 */
export function ActionButton({
  action,
  children,
  confirm: question,
  title,
  danger = false,
  variant = "icon",
  disabled = false,
}: {
  action: FormAction;
  children: ReactNode;
  confirm?: string;
  title?: string;
  danger?: boolean;
  variant?: "icon" | "ghost" | "danger" | "primary";
  disabled?: boolean;
}) {
  const [state, dispatch, pending] = useActionState<ActionResult | null, FormData>(async (_prev, fd) => {
    try {
      return await action(fd);
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
      return { ok: false, errors: { _: "Ei õnnestunud. Laadi leht uuesti." } };
    }
  }, null);
  const error = state && !state.ok ? Object.values(state.errors ?? {})[0] : null;
  const className =
    variant === "icon"
      ? styles.iconBtn
      : variant === "danger"
        ? `sg-btn ${styles.dangerBtn}`
        : variant === "primary"
          ? "sg-btn sg-btn--primary"
          : "sg-btn sg-btn--ghost";
  return (
    <form
      className={styles.inlineForm}
      onSubmit={(e) => {
        e.preventDefault();
        if (question && !window.confirm(question)) return;
        const fd = new FormData(e.currentTarget);
        startTransition(() => dispatch(fd));
      }}
    >
      <button type="submit" className={className} title={title} aria-label={title} data-danger={danger || undefined} disabled={pending || disabled}>
        {children}
      </button>
      {error ? (
        <span className={styles.inlineError} role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}
