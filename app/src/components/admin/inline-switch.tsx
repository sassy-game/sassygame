"use client";

import { useEffect, useId, useOptimistic, useRef, useState, useTransition } from "react";
import type { ActionResult } from "./action-result";
import { useSaveHub } from "./save-hub";
import styles from "./admin.module.css";

// A switch in a list row that saves at once (docs/design/admin.md 5: "Esile", "Aktiivne"). It shows the new state
// straight away and goes back, with the reason beside it, if the save fails. The top bar's save status follows it.

export function InlineSwitch({ checked, label, action }: { checked: boolean; label: string; action: (on: boolean) => Promise<ActionResult> }) {
  const [shown, setShown] = useOptimistic(checked);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();
  const hub = useSaveHub();
  const hubId = useId();
  const last = useRef<boolean | null>(null);

  useEffect(() => () => hub?.remove(hubId), [hub, hubId]);

  const save = (on: boolean) => {
    last.current = on;
    setError(null);
    const report = (kind: "saving" | "saved" | "failed", message?: string, session?: boolean) =>
      hub?.set(hubId, { kind, at: Date.now(), message, session, manual: true, retry: () => last.current !== null && save(last.current), flush: () => {} });
    start(async () => {
      setShown(on);
      report("saving");
      try {
        const r = await action(on);
        if (r?.ok) report("saved");
        else {
          const message = Object.values(r?.errors ?? {})[0] ?? "Ei salvestatud.";
          setError(message);
          // refused, with the reason beside the switch: it is back as it was, and nothing waits
          if (r?.retry || r?.session) report("failed", message, r.session);
          else hub?.remove(hubId);
        }
      } catch {
        const message = "Ei salvestatud. Kontrolli ühendust.";
        setError(message);
        report("failed", message);
      }
    });
  };

  return (
    <span className={styles.switchWrap} data-no-toggle>
      <label className={styles.switch} title={error ?? label}>
        <input type="checkbox" role="switch" checked={shown} aria-label={label} onChange={(e) => save(e.target.checked)} />
        <span aria-hidden="true" />
      </label>
      {error ? (
        <span className={styles.inlineError} role="alert">
          {error}
        </span>
      ) : null}
    </span>
  );
}
