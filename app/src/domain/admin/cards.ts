import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { cards, packs } from "@/db/schema";
import { CARD_TYPES, CARD_TYPES_OF_KIND, hasOptionalPair, isDeedType, type CardType, type PackKind } from "@/domain/game-kinds";
import { LOCALES, type Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { CARD_TEXT_MAX, parseBulkCards, parseBulkTranslations } from "./card-bulk";
import { fail, type FormResult, i18nField, intField, parseWith } from "./form";
import { pg } from "./db";
import { moveInOrder } from "./order";

// The cards of a pack: one at a time, many at once (card-bulk.ts), and their order.

export type Card = typeof cards.$inferSelect;

/** What each card type is called in the admin: the words the player sees on the card in CHALLENGES. */
export const CARD_TYPE_LABEL: Record<CardType, string> = {
  question: "Küsimus",
  choice: "Valik (A või B)",
  task: "Üllatuskaart (punane)",
  guess: "Küsimus teise kohta",
  challenge: "Üllatuskaart (punane)",
};

export const cardTypeLabel = (type: CardType) => CARD_TYPE_LABEL[type];

const hasEt = (v: I18n) => !!v.et;

/** A card's fields for a pack of `kind`: the type must be one the kind holds, and the texts what the type needs. */
export function cardSchema(kind: PackKind) {
  const allowed = CARD_TYPES_OF_KIND[kind];
  return z
    .object({
      type: z.enum(CARD_TYPES, { error: "Vali kaardi tüüp." }).refine((t) => allowed.includes(t), "See tüüp ei sobi sellesse pakki."),
      level: intField(1, 5),
      body: i18nField({ max: CARD_TEXT_MAX }),
      optionA: i18nField({ max: CARD_TEXT_MAX }),
      optionB: i18nField({ max: CARD_TEXT_MAX }),
    })
    .superRefine((v, ctx) => {
      if (v.type === "choice") {
        if (!hasEt(v.optionA)) ctx.addIssue({ code: "custom", path: ["optionA", "et"], message: "Variant A on kohustuslik." });
        if (!hasEt(v.optionB)) ctx.addIssue({ code: "custom", path: ["optionB", "et"], message: "Variant B on kohustuslik." });
        return;
      }
      if (!hasEt(v.body)) ctx.addIssue({ code: "custom", path: ["body", "et"], message: "Eestikeelne tekst on kohustuslik." });
      if (hasOptionalPair(v.type) && hasEt(v.optionA) !== hasEt(v.optionB)) {
        const message = isDeedType(v.type) ? "Anna mõlemad valikud või mitte kumbagi." : "Anna mõlemad vastusevariandid või mitte kumbagi.";
        ctx.addIssue({ code: "custom", path: [hasEt(v.optionA) ? "optionB" : "optionA", "et"], message });
      }
    })
    .transform((v) => (v.type === "choice" || hasOptionalPair(v.type) ? v : { ...v, optionA: {}, optionB: {} }));
}

export type CardInput = z.output<ReturnType<typeof cardSchema>>;

export const parseCard = (kind: PackKind, input: unknown): FormResult<CardInput> => parseWith(cardSchema(kind), input);

export async function listCards(db: Q, packId: string): Promise<Card[]> {
  return db.select().from(cards).where(eq(cards.packId, packId)).orderBy(asc(cards.position), asc(cards.createdAt), asc(cards.id));
}

async function nextPosition(db: Q, packId: string): Promise<number> {
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${cards.position}), -1)::int` }).from(cards).where(eq(cards.packId, packId));
  return max + 1;
}

export async function addCard(db: Q, packId: string, input: CardInput): Promise<string> {
  const [row] = await pg(db)
    .insert(cards)
    .values({ packId, ...input, position: await nextPosition(db, packId) })
    .returning({ id: cards.id });
  return row.id;
}

export async function updateCard(db: Q, packId: string, cardId: string, input: CardInput, now = new Date()): Promise<boolean> {
  const rows = await pg(db)
    .update(cards)
    .set({ ...input, updatedAt: now })
    .where(and(eq(cards.id, cardId), eq(cards.packId, packId)))
    .returning({ id: cards.id });
  return rows.length > 0;
}

/** Numbers the pack's cards 0, 1, 2… in `ids` order. */
async function renumber(db: Q, ids: string[]) {
  for (const [position, id] of ids.entries()) await db.update(cards).set({ position }).where(eq(cards.id, id));
}

export async function deleteCard(db: Q, packId: string, cardId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(cards).where(and(eq(cards.id, cardId), eq(cards.packId, packId)));
    await renumber(
      tx,
      (await listCards(tx, packId)).map((c) => c.id),
    );
  });
}

export async function moveCard(db: Q, packId: string, cardId: string, dir: "up" | "down"): Promise<void> {
  await db.transaction(async (tx) => {
    const order = moveInOrder(
      (await listCards(tx, packId)).map((c) => c.id),
      cardId,
      dir,
    );
    if (order) await renumber(tx, order);
  });
}

// ---------------------------------------------------------------- bulk

export const bulkSchema = z.object({
  mode: z.enum(["add", "translate"]).catch("add"),
  lang: z.enum(LOCALES).catch("et"),
  type: z.enum(CARD_TYPES).optional().catch(undefined),
  level: intField(1, 5).catch(1),
  text: z.string().catch(""),
});
export type BulkInput = z.output<typeof bulkSchema>;

/** Adds one card per line, or fills a language of the existing cards in order. Nothing is saved when a line is wrong. */
export async function bulkCards(db: Q, pack: { id: string; kind: PackKind }, input: BulkInput): Promise<FormResult<{ count: number; total: number }>> {
  const lang: Locale = input.lang;
  if (input.mode === "add") {
    const allowed = CARD_TYPES_OF_KIND[pack.kind];
    const type = input.type && allowed.includes(input.type) ? input.type : allowed[0];
    if (!type) return fail({ _: "Sellesse pakki ei käi kaardid." });
    const parsed = parseBulkCards(input.text, { type, level: input.level });
    if (parsed.errors.length) return fail({ text: parsed.errors.map((e) => (e.line ? `Rida ${e.line}: ${e.message}` : e.message)).join("\n") });
    if (!parsed.cards.length) return fail({ text: "Kleebi vähemalt üks rida." });
    let total = 0;
    await db.transaction(async (tx) => {
      const start = await nextPosition(tx, pack.id);
      await tx.insert(cards).values(
        parsed.cards.map((c, i) => ({
          packId: pack.id,
          type,
          level: c.level,
          position: start + i,
          body: c.body ? { [lang]: c.body } : {},
          optionA: c.optionA ? { [lang]: c.optionA } : {},
          optionB: c.optionB ? { [lang]: c.optionB } : {},
        })),
      );
      total = start + parsed.cards.length;
    });
    return { ok: true, value: { count: parsed.cards.length, total }, message: `Lisatud ${parsed.cards.length} kaarti.` };
  }

  const existing = await listCards(db, pack.id);
  const parsed = parseBulkTranslations(input.text, existing);
  if (parsed.errors.length) return fail({ text: parsed.errors.map((e) => (e.line ? `Rida ${e.line}: ${e.message}` : e.message)).join("\n") });
  if (!parsed.updates.length) return fail({ text: "Kleebi vähemalt üks rida." });
  const byId = new Map(existing.map((c) => [c.id, c]));
  const now = new Date();
  await db.transaction(async (tx) => {
    for (const u of parsed.updates) {
      const card = byId.get(u.id)!;
      await tx
        .update(cards)
        .set({
          body: u.body !== undefined ? { ...card.body, [lang]: u.body } : card.body,
          optionA: u.optionA !== undefined ? { ...card.optionA, [lang]: u.optionA } : card.optionA,
          optionB: u.optionB !== undefined ? { ...card.optionB, [lang]: u.optionB } : card.optionB,
          updatedAt: now,
        })
        .where(eq(cards.id, u.id));
    }
  });
  return {
    ok: true,
    value: { count: parsed.updates.length, total: existing.length },
    message: `Tõlge (${lang.toUpperCase()}) lisatud ${parsed.updates.length} kaardile ${existing.length}-st.`,
  };
}

/** The pack a card form talks about (its kind decides the types). */
export async function packKindOf(db: Q, packId: string): Promise<{ id: string; kind: PackKind } | null> {
  const [row] = await db.select({ id: packs.id, kind: packs.kind }).from(packs).where(eq(packs.id, packId)).limit(1);
  return row ?? null;
}
