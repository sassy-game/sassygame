import { and, asc, eq, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { cards, orders, packs, scenarios } from "@/db/schema";
import { CARD_TYPES_OF_KIND, PACK_KINDS, WORLD_OF_KIND, WORLDS, type PackKind } from "@/domain/game-kinds";
import { isMediaKey } from "@/server/media-url";
import {
  checkField,
  colourField,
  eurosField,
  fail,
  type FormResult,
  i18nField,
  intField,
  isUniqueViolation,
  parseWith,
  slugField,
  statusField,
} from "./form";
import { pg } from "./db";
import { moveInOrder } from "./order";

// The packs of the admin: the list with its filters and order, and creating and saving a pack.

export type Pack = typeof packs.$inferSelect;

/** An optional image key from the cover field: one putMedia made, or empty. */
export const coverField = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().refine((v) => v === "" || isMediaKey(v), "Vigane pilt, laadi see uuesti üles."),
).transform((v) => v || null);

/** Slugs that a route already uses next to /checkout/[slug]. */
export const RESERVED_PACK_SLUGS: ReadonlySet<string> = new Set(["return", "mock"]);

export const packSchema = z
  .object({
    // /checkout/return and /checkout/mock/… are pages of their own: a pack with such a slug could never be bought.
    slug: slugField.refine((s) => !RESERVED_PACK_SLUGS.has(s), "See slug on rakenduse enda jaoks, vali teine."),
    kind: z.enum(PACK_KINDS, { error: "Vali paki tüüp." }),
    title: i18nField({ required: true, max: 120 }),
    tagline: i18nField({ max: 200 }),
    description: i18nField({ max: 4000 }),
    usage: i18nField({ max: 120 }),
    intensity: intField(1, 5),
    price: eurosField(),
    previewCount: intField(0, 100),
    ownAccent: checkField,
    accent: colourField.optional(),
    featured: checkField,
    status: statusField,
    coverKey: coverField,
  })
  .transform(({ ownAccent, accent, price, ...v }) => ({
    ...v,
    world: WORLD_OF_KIND[v.kind],
    priceCents: price,
    accent: ownAccent && accent ? accent : null,
  }));

export type PackInput = z.output<typeof packSchema>;

export function parsePack(input: unknown): FormResult<PackInput> {
  return parseWith(packSchema, input);
}

/** Is the slug used by another row of `table` (packs: unique; ignores `exceptId`)? */
export async function packSlugTaken(db: Q, slug: string, exceptId?: string | null): Promise<boolean> {
  const where = exceptId ? and(eq(packs.slug, slug), ne(packs.id, exceptId)) : eq(packs.slug, slug);
  const [row] = await db.select({ id: packs.id }).from(packs).where(where).limit(1);
  return !!row;
}

const SLUG_TAKEN = { slug: "See slug on juba kasutusel." };

/** Creates a pack at the end of the order. */
export async function createPack(db: Q, input: PackInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  if (await packSlugTaken(db, input.slug)) return fail(SLUG_TAKEN);
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${packs.position}), -1)::int` }).from(packs);
  try {
    const [row] = await pg(db)
      .insert(packs)
      .values({ ...input, position: max + 1, publishedAt: input.status === "published" ? now : null, createdAt: now, updatedAt: now })
      .returning({ id: packs.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

/** Can a pack with these cards and scenarios become `kind`? Its cards must all be types the new kind holds. */
async function kindChangeProblem(db: Q, packId: string, kind: PackKind): Promise<string | null> {
  const allowed = CARD_TYPES_OF_KIND[kind];
  const types = await db.selectDistinct({ type: cards.type }).from(cards).where(eq(cards.packId, packId));
  if (types.some((t) => !allowed.includes(t.type))) return "Tüüpi ei saa muuta: pakil on kaarte, mis uude tüüpi ei sobi. Kustuta või muuda need enne.";
  if (kind !== "scenarios") {
    const [s] = await db.select({ id: scenarios.id }).from(scenarios).where(eq(scenarios.packId, packId)).limit(1);
    if (s) return "Tüüpi ei saa muuta: pakil on stsenaariume.";
  }
  return null;
}

/** Saves a pack. The first publish sets publishedAt; later ones keep it. */
export async function updatePack(db: Q, id: string, input: PackInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  const [current] = await db.select().from(packs).where(eq(packs.id, id)).limit(1);
  if (!current) return fail({ _: "Pakki ei leitud." });
  if (await packSlugTaken(db, input.slug, id)) return fail(SLUG_TAKEN);
  if (input.kind !== current.kind) {
    const problem = await kindChangeProblem(db, id, input.kind);
    if (problem) return fail({ kind: problem });
  }
  const publishedAt = current.publishedAt ?? (input.status === "published" ? now : null);
  try {
    await db
      .update(packs)
      .set({ ...input, publishedAt, updatedAt: now })
      .where(eq(packs.id, id));
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
  return { ok: true, value: { id } };
}

export async function getPack(db: Q, id: string): Promise<Pack | null> {
  const [row] = await db.select().from(packs).where(eq(packs.id, id)).limit(1);
  return row ?? null;
}

export type PackFilter = { world?: (typeof WORLDS)[number]; kind?: PackKind; status?: Pack["status"] };

export const packFilterSchema = z.object({
  world: z.enum(WORLDS).optional().catch(undefined),
  kind: z.enum(PACK_KINDS).optional().catch(undefined),
  status: statusField.optional().catch(undefined),
});

function filterWhere(f: PackFilter): SQL | undefined {
  const parts = [f.world && eq(packs.world, f.world), f.kind && eq(packs.kind, f.kind), f.status && eq(packs.status, f.status)].filter(
    (x): x is SQL => !!x,
  );
  return parts.length ? and(...parts) : undefined;
}

const ORDER = [asc(packs.position), asc(packs.createdAt), asc(packs.id)] as const;

/** The packs in their order, with how many cards and scenarios each has and whether any order points at it. */
export async function listPacks(db: Q, filter: PackFilter = {}) {
  return db
    .select({
      pack: packs,
      // (written out: drizzle leaves the table name off columns in a one-table select, see codes.ts)
      cardCount: sql<number>`(select count(*)::int from "cards" c where c."pack_id" = "packs"."id")`,
      scenarioCount: sql<number>`(select count(*)::int from "scenarios" s where s."pack_id" = "packs"."id")`,
    })
    .from(packs)
    .where(filterWhere(filter))
    .orderBy(...ORDER);
}

/** All packs for selects (id, slug, title), in order. */
export async function packOptions(db: Q) {
  return db.select({ id: packs.id, slug: packs.slug, title: packs.title, status: packs.status, kind: packs.kind }).from(packs).orderBy(...ORDER);
}

/**
 * Moves a pack one place up or down. With a filter it trades places with its neighbour among the packs the filter shows
 * (the list the admin sees); every pack is then numbered 0, 1, 2… in the new order.
 */
export async function movePack(db: Q, id: string, dir: "up" | "down", filter: PackFilter = {}): Promise<void> {
  await db.transaction(async (tx) => {
    const all = await tx.select({ id: packs.id }).from(packs).orderBy(...ORDER).for("update");
    const shown = new Set((await tx.select({ id: packs.id }).from(packs).where(filterWhere(filter))).map((r) => r.id));
    const order = moveInOrder(
      all.map((r) => r.id),
      id,
      dir,
      shown,
    );
    if (!order) return;
    for (const [position, packId] of order.entries()) await tx.update(packs).set({ position }).where(eq(packs.id, packId));
  });
}

/** A pack may be deleted only while no order points at it (the books keep orders). Cards and scenarios go with it. */
export async function deletePack(db: Q, id: string): Promise<FormResult> {
  const [o] = await db.select({ id: orders.id }).from(orders).where(eq(orders.packId, id)).limit(1);
  if (o) return fail({ _: "Pakil on tellimusi, seda ei saa kustutada. Arhiveeri see." });
  await db.delete(packs).where(eq(packs.id, id));
  return { ok: true, value: undefined };
}
