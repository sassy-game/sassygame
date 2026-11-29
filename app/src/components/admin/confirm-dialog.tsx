"use client";

import { useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Dialog } from "./dialog";
import styles from "./admin.module.css";

// Destructive actions ask here (docs/design/admin.md 2.2), never with the browser's own confirm box: the same look as the
// rest of the admin, a sheet on a phone, and "Loobu" has the focus first. `typed`: the action waits until the person has
// typed the given text (deleting an account: its e-mail). Rendered into <body>, so its buttons and field never reach the
// form around the button that opened it (an autosave form would save on them).

export type Question = {
  title: string;
  body?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  /** Type this exactly (case does not matter) before the action runs. */
  typed?: { label: string; value: string };
};

export function ConfirmDialog({ question, onAnswer }: { question: Question; onAnswer: (yes: boolean, typed: string) => void }) {
  const [text, setText] = useState("");
  const fieldId = useId();
  const { title, body, confirmLabel = "Jah", danger = false, typed } = question;
  const ready = !typed || text.trim().toLowerCase() === typed.value.trim().toLowerCase();
  return createPortal(
    <Dialog
      open
      onClose={() => onAnswer(false, "")}
      title={title}
      actions={
        <>
          <button type="button" className="sg-btn sg-btn--ghost" onClick={() => onAnswer(false, "")}>
            Loobu
          </button>
          <button type="button" className={danger ? `sg-btn ${styles.dangerBtn}` : "sg-btn sg-btn--primary"} disabled={!ready} onClick={() => onAnswer(true, text)}>
            {confirmLabel}
          </button>
        </>
      }
    >
      {body ? <div className={styles.dialogLead}>{body}</div> : null}
      {typed ? (
        <div className="sg-field">
          <label htmlFor={fieldId}>{typed.label}</label>
          <input
            id={fieldId}
            className="sg-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && ready) {
                e.preventDefault();
                onAnswer(true, text);
              }
            }}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={typed.value}
          />
        </div>
      ) : null}
    </Dialog>,
    document.body,
  );
}

/**
 * `const [ask, dialog] = useConfirm()`: `await ask({ title, … })` answers true or false (and what was typed); render
 * `dialog` anywhere in the component.
 */
export function useConfirm() {
  const [pending, setPending] = useState<{ question: Question; resolve: (a: { yes: boolean; typed: string }) => void } | null>(null);
  const ask = (question: Question) => new Promise<{ yes: boolean; typed: string }>((resolve) => setPending({ question, resolve }));
  const dialog = pending ? (
    <ConfirmDialog
      question={pending.question}
      onAnswer={(yes, typed) => {
        pending.resolve({ yes, typed });
        setPending(null);
      }}
    />
  ) : null;
  return [ask, dialog] as const;
}
