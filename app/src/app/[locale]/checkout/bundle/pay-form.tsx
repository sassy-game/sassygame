"use client";

import { useActionState } from "react";
import type { Dict } from "@/i18n/dict";
import type { BundlePayState } from "./state";

/** The bundle's one button: no discount code here (a bundle is the cheaper way already). */
export function BundlePayForm({
  action,
  label,
  t,
}: {
  action: (prev: BundlePayState, formData: FormData) => Promise<BundlePayState>;
  label: string;
  t: Dict["store"]["checkout"];
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  return (
    <form action={formAction}>
      {state.error && (
        <p className="sg-error" role="alert">
          {t.errors[state.error]}
        </p>
      )}
      <button className="sg-btn sg-btn--primary sg-btn--block" disabled={pending} aria-busy={pending || undefined}>
        {pending ? t.working : label}
      </button>
    </form>
  );
}
