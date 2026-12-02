"use client";

import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import type { Locale } from "@/i18n/config";
import type { ActionResult, FormAction } from "./action-result";
import { AutosaveForm } from "./autosave-form";
import { useConfirm } from "./confirm-dialog";
import { FormCtx, FormLangSwitch } from "./form-context";
import styles from "./admin.module.css";

export { useAdminForm } from "./form-context";

// The admin's forms. With `autosave`, an AdminForm saves itself (autosave-form.tsx): every form that edits something
// that already exists. Without it, the form sends its fields when its button is pressed and shows what came back: a note
// next to the button, and each field's own message under it (fields.tsx reads them from the context) — forms that create
// something, or do something that cannot be taken back. The submit is handled here (not by <form action>), so React does
// not empty the fields after a save, and a failed save keeps what was typed. `reset`: after a successful save the fields
// start over and the first [data-autofocus] field gets the focus (fast entry of cards). `langSwitch`: one switch moves
// every translatable field of the form to ET, EN or RU.

type State = { result: ActionResult | null; saved: number };

type Props = {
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
  /** Save every change by itself (edit forms). */
  autosave?: boolean;
};

export function AdminForm(props: Props) {
  if (props.autosave) {
    const { action, children, langSwitch, inlineBar, extra, id } = props;
    return <AutosaveForm {...{ action, langSwitch, inlineBar, extra, id }}>{children}</AutosaveForm>;
  }
  return <ExplicitForm {...props} />;
}

function ExplicitForm({ action, children, submitLabel = "Salvesta", reset = false, langSwitch = false, inlineBar = false, extra, id }: Props) {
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
    <FormCtx.Provider value={{ errors, lang, langVersion, pending }}>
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
          <FormLangSwitch
            lang={lang}
            onChange={(l) => {
              setLang(l);
              setLangVersion((v) => v + 1);
            }}
          />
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
    </FormCtx.Provider>
  );
}

/**
 * A named submit button inside an autosave form: an explicit save that sends its own name and value too (e.g. the legal
 * pages' "material change", which raises the version). Asks first (ConfirmDialog) when `confirm` is given.
 */
export function ExplicitSaveButton({
  name,
  value = "on",
  confirm: question,
  confirmBody,
  confirmLabel,
  children,
}: {
  name: string;
  value?: string;
  confirm?: string;
  confirmBody?: ReactNode;
  confirmLabel?: string;
  children: ReactNode;
}) {
  const [ask, dialog] = useConfirm();
  const asked = useRef(false);
  return (
    <>
      <button
        type="submit"
        name={name}
        value={value}
        className="sg-btn sg-btn--ghost"
        onClick={async (e) => {
          if (!question || asked.current) {
            asked.current = false;
            return;
          }
          e.preventDefault();
          const button = e.currentTarget;
          const { yes } = await ask({ title: question, body: confirmBody, confirmLabel: confirmLabel ?? (typeof children === "string" ? children : "Jah") });
          if (!yes) return;
          asked.current = true;
          button.click();
        }}
      >
        {children}
      </button>
      {dialog}
    </>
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
  confirmBody,
  confirmLabel,
  typed,
  title,
  danger = false,
  variant = "icon",
  disabled = false,
}: {
  action: FormAction;
  children: ReactNode;
  /** Ask first (ConfirmDialog): the question is its title. */
  confirm?: string;
  confirmBody?: ReactNode;
  /** The dialog's main button; by default the button's own words, or "Kustuta" for an icon. */
  confirmLabel?: string;
  /** Type this before the action runs; what was typed is sent as `name`. */
  typed?: { name: string; label: string; value: string };
  title?: string;
  danger?: boolean;
  /** "bar": the phone top bar's 44 px "+"; "tile": one of the overview's tiles. */
  variant?: "icon" | "ghost" | "danger" | "primary" | "bar" | "tile";
  disabled?: boolean;
}) {
  const [ask, dialog] = useConfirm();
  const [state, dispatch, pending] = useActionState<ActionResult | null, FormData>(async (_prev, fd) => {
    try {
      return await action(fd);
    } catch (e) {
      if (e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_")) throw e;
      return { ok: false, errors: { _: "Ei õnnestunud. Laadi leht uuesti." } };
    }
  }, null);
  const error = state && !state.ok ? Object.values(state.errors ?? {})[0] : null;
  const className = {
    icon: styles.iconBtn,
    bar: styles.barPlus,
    tile: styles.quickTile,
    danger: `sg-btn ${styles.dangerBtn}`,
    primary: "sg-btn sg-btn--primary",
    ghost: "sg-btn sg-btn--ghost",
  }[variant];
  return (
    <form
      className={styles.inlineForm}
      onSubmit={async (e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        if (question || typed) {
          const isDanger = danger || variant === "danger";
          const label = confirmLabel ?? (typeof children === "string" && children.length > 1 ? children : isDanger ? "Kustuta" : "Jah");
          const answer = await ask({ title: question ?? "Kas oled kindel?", body: confirmBody, confirmLabel: label, danger: isDanger, typed });
          if (!answer.yes) return;
          if (typed) fd.set(typed.name, answer.typed);
        }
        startTransition(() => dispatch(fd));
      }}
    >
      <button type="submit" className={className} title={title} aria-label={title} data-danger={danger || undefined} disabled={pending || disabled}>
        {children}
      </button>
      {dialog}
      {error ? (
        <span className={styles.inlineError} role="alert">
          {error}
        </span>
      ) : null}
    </form>
  );
}
