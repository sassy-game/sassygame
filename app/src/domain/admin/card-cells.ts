import { and, asc, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { cards } from "@/db/schema";
import { CARD_TYPES, CARD_TYPES_OF_KIND, type CardType } from "@/domain/game-kinds";
import { LOCALES, type Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { CARD_TEXT_MAX } from "./card-bulk";
import { listCards, packKindOf, parseCard, type Card } from "./cards";
import { fail, type FormResult } from "./form";
import { pg } from "./db";

// The card table (docs/design/admin.md, 6.4): a card is edited one row at a time. The client sends what changed in a row
// (texts per field and language, the level, the type) and the server checks the whole card that would result before it
// stores anything: a refused row keeps its last good version. A new card is made when its row first holds a whole card.

export const CELL_FIELDS = ["body", "optionA", "optionB"] as const;
export type CellField = (typeof CELL_FIELDS)[number];
export type Cell = { field: CellField; locale: Locale; value: string };

const cellSchema = z.object({ field: z.enum(CELL_FIELDS), locale: z.enum(LOCALES), value: z.string().max(CARD_TEXT_MAX * 4) });

export const cardPatchSchema = z.object({
  type: z.enum(CARD_TYPES).optional(),
  level: z.number().int().min(1).max(5).optional(),
  cells: z.array(cellSchema).max(30).default([]),
});
export type CardPatch = z.input<typeof cardPatchSchema>;

export const newCardSchema = z.object({
  /** Made by the browser: a card sent again after its answer was lost is still one card. */
  id: z.uuid().optional(),
  type: z.enum(CARD_TYPES),
  level: z.number().int().min(1).max(5),
  cells: z.array(cellSchema).max(30),
});
export type NewCard = z.input<typeof newCardSchema>;

type Texts = { body: I18n; optionA: I18n; optionB: I18n };

/** A card's texts with `cells` written in (an empty value takes that language away). */
export function withCells(texts: Texts, cells: Cell[]): Texts {
  const next: Texts = { body: { ...texts.body }, optionA: { ...texts.optionA }, optionB: { ...texts.optionB } };
  for (const c of cells) next[c.field] = { ...next[c.field], [c.locale]: c.value };
  return next;
}

/** The card as the server keeps it: what the client may show after a save. */
export type StoredCard = Pick<Card, "id" | "type" | "level" | "position" | "body" | "optionA" | "optionB">;
const stored = (c: Card): StoredCard => ({ id: c.id, type: c.type, level: c.level, position: c.position, body: c.body, optionA: c.optionA, optionB: c.optionB });

async function cardOf(db: Q, packId: string, cardId: string): Promise<Card | null> {
  const [row] = await db
    .select()
    .from(cards)
    .where(and(eq(cards.id, cardId), eq(cards.packId, packId)))
    .limit(1);
  return row ?? null;
}

/** Changes one card (a row of the table). Nothing is stored when the card that would result is not a whole card. */
export async function patchCard(db: Q, packId: string, cardId: string, input: CardPatch, now = new Date()): Promise<FormResult<StoredCard>> {
  const patch = cardPatchSchema.parse(input);
  const pack = await packKindOf(db, packId);
  if (!pack) return fail({ _: "Pakki ei leitud." });
  const card = await cardOf(db, pack.id, cardId);
  if (!card) return fail({ _: "Kaarti ei leitud. Võib-olla kustutati see teises aknas." });
  const texts = withCells(card, patch.cells as Cell[]);
  const parsed = parseCard(pack.kind, { type: patch.type ?? card.type, level: patch.level ?? card.level, ...texts });
  if (!parsed.ok) return parsed;
  const [row] = await pg(db)
    .update(cards)
    .set({ ...parsed.value, updatedAt: now })
    .where(eq(cards.id, card.id))
    .returning();
  return { ok: true, value: stored(row) };
}

/**
 * Makes a card from the new row, last in the pack (or right after `afterId`). The same row sent again (its first answer
 * was lost) changes the card it made to what the row says now.
 */
export async function createCardFromRow(db: Q, packId: string, input: NewCard, afterId?: string | null): Promise<FormResult<StoredCard>> {
  const row = newCardSchema.parse(input);
  const pack = await packKindOf(db, packId);
  if (!pack) return fail({ _: "Pakki ei leitud." });
  if (!CARD_TYPES_OF_KIND[pack.kind].includes(row.type)) return fail({ type: "See tüüp ei sobi sellesse pakki." });
  const texts = withCells({ body: {}, optionA: {}, optionB: {} }, row.cells as Cell[]);
  const parsed = parseCard(pack.kind, { type: row.type, level: row.level, ...texts });
  if (!parsed.ok) return parsed;
  const created = await db.transaction(async (tx) => {
    const position = await insertPosition(tx, pack.id, afterId ?? null);
    const [r] = await pg(tx)
      .insert(cards)
      .values({ id: row.id, packId: pack.id, ...parsed.value, position })
      .onConflictDoNothing({ target: cards.id })
      .returning();
    if (r || !row.id) return r;
    const [again] = await pg(tx)
      .update(cards)
      .set({ ...parsed.value, updatedAt: new Date() })
      .where(and(eq(cards.id, row.id), eq(cards.packId, pack.id)))
      .returning();
    return again;
  });
  return created ? { ok: true, value: stored(created) } : fail({ _: "Kaarti ei õnnestunud lisada. Laadi leht uuesti." });
}

/** Makes room after `afterId` (or at the end) and gives that position. */
async function insertPosition(db: Q, packId: string, afterId: string | null): Promise<number> {
  const after = afterId ? await cardOf(db, packId, afterId) : null;
  if (!after) {
    const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${cards.position}), -1)::int` }).from(cards).where(eq(cards.packId, packId));
    return max + 1;
  }
  await db
    .update(cards)
    .set({ position: sql`${cards.position} + 1` })
    .where(and(eq(cards.packId, packId), gte(cards.position, after.position + 1)));
  return after.position + 1;
}

/** A copy of a card, right after it. */
export async function duplicateCard(db: Q, packId: string, cardId: string): Promise<FormResult<StoredCard>> {
  return db.transaction(async (tx) => {
    const card = await cardOf(tx, packId, cardId);
    if (!card) return fail({ _: "Kaarti ei leitud." });
    const position = await insertPosition(tx, packId, card.id);
    const [r] = await pg(tx)
      .insert(cards)
      .values({ packId, type: card.type, level: card.level, body: card.body, optionA: card.optionA, optionB: card.optionB, position })
      .returning();
    return { ok: true as const, value: stored(r) };
  });
}

/** Moves a card to `index` (0 = first) and numbers the pack again. Answers the new order of ids. */
export async function moveCardTo(db: Q, packId: string, cardId: string, index: number): Promise<FormResult<string[]>> {
  return db.transaction(async (tx) => {
    const ids = (await listCards(tx, packId)).map((c) => c.id);
    const from = ids.indexOf(cardId);
    if (from < 0) return fail({ _: "Kaarti ei leitud." });
    const to = Math.max(0, Math.min(ids.length - 1, Math.trunc(index)));
    ids.splice(from, 1);
    ids.splice(to, 0, cardId);
    for (const [position, id] of ids.entries()) await tx.update(cards).set({ position }).where(eq(cards.id, id));
    return { ok: true as const, value: ids };
  });
}

export const restoreSchema = z.object({
  id: z.uuid(),
  type: z.enum(CARD_TYPES),
  level: z.number().int().min(1).max(5),
  position: z.number().int().min(0),
  body: z.partialRecord(z.enum(LOCALES), z.string().max(CARD_TEXT_MAX)),
  optionA: z.partialRecord(z.enum(LOCALES), z.string().max(CARD_TEXT_MAX)),
  optionB: z.partialRecord(z.enum(LOCALES), z.string().max(CARD_TEXT_MAX)),
});

/** Puts a deleted card back where it was ("Võta tagasi" after a delete). */
export async function restoreCard(db: Q, packId: string, input: z.input<typeof restoreSchema>): Promise<FormResult<StoredCard>> {
  const card = restoreSchema.parse(input);
  const pack = await packKindOf(db, packId);
  if (!pack) return fail({ _: "Pakki ei leitud." });
  if (!CARD_TYPES_OF_KIND[pack.kind].includes(card.type as CardType)) return fail({ _: "See tüüp ei sobi sellesse pakki." });
  return db.transaction(async (tx) => {
    // put back already: the first answer was lost on the way
    const there = await cardOf(tx, pack.id, card.id);
    if (there) return { ok: true as const, value: stored(there) };
    await tx
      .update(cards)
      .set({ position: sql`${cards.position} + 1` })
      .where(and(eq(cards.packId, pack.id), gte(cards.position, card.position)));
    const [r] = await pg(tx)
      .insert(cards)
      .values({ ...card, packId: pack.id })
      .returning();
    return { ok: true as const, value: stored(r) };
  });
}

/** The pack's cards as the table starts with them. */
export async function tableCards(db: Q, packId: string): Promise<StoredCard[]> {
  return (await db.select().from(cards).where(eq(cards.packId, packId)).orderBy(asc(cards.position), asc(cards.createdAt), asc(cards.id))).map(stored);
}
