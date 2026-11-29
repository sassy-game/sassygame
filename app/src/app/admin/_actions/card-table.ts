"use server";

import { createCardFromRow, duplicateCard, moveCardTo, patchCard, restoreCard, type CardPatch, type NewCard, type StoredCard } from "@/domain/admin/card-cells";
import { deleteCard } from "@/domain/admin/cards";
import { idOf, quietAction, type QuietResult } from "../_lib/action";

// The card table's actions (components/admin/card-table.tsx): one row at a time, the stored card back.

export async function patchCardAction(packId: string, cardId: string, patch: CardPatch): Promise<QuietResult<StoredCard>> {
  return quietAction("patch card", (db) => patchCard(db, idOf(packId), idOf(cardId), patch));
}

export async function createCardAction(packId: string, row: NewCard, afterId: string | null): Promise<QuietResult<StoredCard>> {
  return quietAction("create card", (db) => createCardFromRow(db, idOf(packId), row, afterId ? idOf(afterId) : null));
}

export async function duplicateCardAction(packId: string, cardId: string): Promise<QuietResult<StoredCard>> {
  return quietAction("duplicate card", (db) => duplicateCard(db, idOf(packId), idOf(cardId)));
}

export async function moveCardToAction(packId: string, cardId: string, index: number): Promise<QuietResult<string[]>> {
  return quietAction("move card", (db) => moveCardTo(db, idOf(packId), idOf(cardId), Number(index)));
}

export async function removeCardAction(packId: string, cardId: string): Promise<QuietResult<null>> {
  return quietAction("delete card", async (db) => {
    await deleteCard(db, idOf(packId), idOf(cardId));
    return { ok: true, value: null };
  });
}

export async function restoreCardAction(packId: string, card: StoredCard): Promise<QuietResult<StoredCard>> {
  return quietAction("restore card", (db) => restoreCard(db, idOf(packId), card));
}
