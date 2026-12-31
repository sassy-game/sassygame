"use client";

import { useId, useRef, useState } from "react";
import { FieldError } from "@/components/admin/fields";
import { useAdminForm } from "@/components/admin/admin-form";
import { ui } from "@/components/admin/ui";

// "Soodustus" (docs/design/admin.md 6.8): one number and a % / € switch, so exactly one of the two is ever set. Switching
// the unit empties the number and saves nothing until a new one is typed. It saves when the focus leaves the field, never
// half-typed: a "5" on the way to "50" would be a real discount for a moment.
//
// The number is uncontrolled, like every field in an autosave form: the form re-renders on each input event before
// React's own change handler runs, and a controlled value would be put back.

const euros = (cents: number) => (cents / 100).toFixed(2).replace(".", ",");

export function DiscountInput({ percentOff, amountOffCents }: { percentOff: number | null; amountOffCents: number | null }) {
  const startUnit = amountOffCents !== null ? "€" : "%";
  const [unit, setUnit] = useState<"%" | "€">(startUnit);
  const ref = useRef<HTMLInputElement>(null);
  const id = useId();
  const { errors } = useAdminForm();
  const invalid = !!(errors.percentOff || errors.amountOff);
  const [name, other] = unit === "%" ? ["percentOff", "amountOff"] : ["amountOff", "percentOff"];
  const start = unit !== startUnit ? "" : amountOffCents !== null ? euros(amountOffCents) : (percentOff?.toString() ?? "");
  return (
    <div className="sg-field" data-save="blur">
      <label htmlFor={id}>Soodustus</label>
      <span className={ui.discount}>
        <input
          key={unit}
          ref={ref}
          id={id}
          name={name}
          className={`sg-input ${invalid ? ui.invalid : ""}`}
          defaultValue={start}
          inputMode={unit === "%" ? "numeric" : "decimal"}
          autoComplete="off"
          aria-invalid={invalid || undefined}
          aria-describedby={`${id}-h`}
        />
        <input type="hidden" name={other} value="" />
        <span className={ui.seg} role="group" aria-label="Ühik">
          {(["%", "€"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => {
                if (u === unit) return;
                setUnit(u);
                requestAnimationFrame(() => ref.current?.focus());
              }}
            >
              {u}
            </button>
          ))}
        </span>
      </span>
      <span id={`${id}-h`} className={ui.hint}>
        {unit === "%" ? "1–100 protsenti." : "Summa eurodes, nt 2,50."}
      </span>
      <FieldError name="percentOff" />
      <FieldError name="amountOff" />
    </div>
  );
}
