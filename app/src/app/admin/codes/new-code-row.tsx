"use client";

import { NewRow } from "@/components/admin/new-row";
import { createCodeAction } from "../_actions/sales";

// The same rule as the server's (domain/admin/codes.ts CODE_RE), so a half-typed code is not sent.
const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

export function NewCodeRow() {
  return (
    <NewRow
      list="codes"
      label="Kood"
      placeholder="MARIA10"
      hint="3–32 märki: A–Z, 0–9, - ja _. Tekib 10 % soodustusega ja väljalülitatuna."
      maxLength={32}
      transform={(v) => v.toUpperCase().replace(/\s+/g, "")}
      valid={(v) => CODE_RE.test(v)}
      create={createCodeAction}
    />
  );
}
