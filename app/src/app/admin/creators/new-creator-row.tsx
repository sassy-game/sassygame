"use client";

import { NewRow } from "@/components/admin/new-row";
import { createCreatorAction } from "../_actions/sales";

export function NewCreatorRow() {
  return (
    <NewRow
      list="creators"
      label="Nimi"
      placeholder="Looja või saate nimi"
      hint="Link tekib nimest, vahendustasu 10 %. Muuda pärast reas."
      maxLength={80}
      valid={(v) => v.trim().length >= 2}
      create={createCreatorAction}
    />
  );
}
