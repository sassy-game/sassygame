import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { creators, orders } from "@/db/schema";
import { normalizeEmail } from "@/domain/email";
import { checkField, cleanText, fail, type FormResult, intField, isUniqueViolation, optionalLongText, parseWith, slugField } from "./form";
import { pg } from "./db";
import { slugFromTitle } from "./packs";

// Creators (influencers, podcasts): a personal link <SITE_URL>/r/<slug> and usually a discount code.

export type Creator = typeof creators.$inferSelect;

export const creatorSchema = z.object({
  name: z.preprocess(cleanText, z.string().min(1, "Nimi on kohustuslik.").max(80, "Kuni 80 märki.")),
  slug: slugField,
  email: z
    .preprocess((v) => cleanText(v), z.union([z.literal(""), z.email("Vigane e-posti aadress.").max(254)]))
    .transform((v) => (v ? normalizeEmail(v) : null)),
  commissionPercent: intField(0, 100),
  active: checkField,
  note: optionalLongText(1000),
});

export type CreatorInput = z.output<typeof creatorSchema>;
export const parseCreator = (input: unknown): FormResult<CreatorInput> => parseWith(creatorSchema, input);

export const creatorLink = (siteUrl: string, slug: string) => `${siteUrl.replace(/\/+$/, "")}/r/${slug}`;

/** Every creator with their codes and paid orders so far. */
export async function listCreators(db: Q) {
  return db
    .select({
      creator: creators,
      // (written out: drizzle leaves the table name off columns in a one-table select, see codes.ts)
      // a joined string, not array_agg: the driver hands a text[] back as "{A,B}" (codes never hold a comma)
      codes: sql`coalesce((select string_agg(d."code", ',' order by d."code") from "discount_codes" d where d."creator_id" = "creators"."id"), '')`.mapWith(
        (v: string) => (v ? v.split(",") : []),
      ),
      paidOrders: sql<number>`(select count(*)::int from "orders" o where o."creator_id" = "creators"."id" and o."status" = 'paid')`,
      // any order at all (pending, refunded too): the creator stays for the sales report
      hasOrders: sql<boolean>`exists (select 1 from "orders" o where o."creator_id" = "creators"."id")`,
    })
    .from(creators)
    .orderBy(asc(creators.name));
}

export async function getCreator(db: Q, id: string): Promise<Creator | null> {
  const [row] = await db.select().from(creators).where(eq(creators.id, id)).limit(1);
  return row ?? null;
}

export async function creatorOptions(db: Q) {
  return db.select({ id: creators.id, name: creators.name, active: creators.active }).from(creators).orderBy(asc(creators.name));
}

const SLUG_TAKEN = { slug: "See aadress on juba kasutusel. Vali teine." };

export async function saveCreator(db: Q, id: string | null, input: CreatorInput): Promise<FormResult<{ id: string }>> {
  const [taken] = await db
    .select({ id: creators.id })
    .from(creators)
    .where(id ? and(eq(creators.slug, input.slug), ne(creators.id, id)) : eq(creators.slug, input.slug))
    .limit(1);
  if (taken) return fail(SLUG_TAKEN);
  try {
    if (id) {
      const rows = await pg(db).update(creators).set(input).where(eq(creators.id, id)).returning({ id: creators.id });
      if (!rows.length) return fail({ _: "Loojat ei leitud." });
      return { ok: true, value: { id } };
    }
    const [row] = await pg(db).insert(creators).values(input).returning({ id: creators.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

// ---------------------------------------------------------------- the list (docs/design/admin.md 6.9)

/** "+ Uus looja": made from the name alone; the link's address from the name, 10 % commission, the link working. */
export async function createQuickCreator(db: Q, rawName: string): Promise<FormResult<{ id: string }>> {
  const name = cleanText(rawName);
  if (name.length < 2) return fail({ name: "Kirjuta nimi (vähemalt 2 märki)." });
  if (name.length > 80) return fail({ name: "Kuni 80 märki." });
  const base = slugFromTitle(name) || "looja";
  for (let n = 1; n <= 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    const r = await saveCreator(db, null, { name, slug, email: null, commissionPercent: 10, active: true, note: null });
    if (r.ok || !("slug" in r.errors)) return r;
  }
  return fail({ name: "Sellest nimest ei saa vaba aadressi. Muuda nime." });
}

export async function setCreatorActive(db: Q, id: string, active: boolean): Promise<boolean> {
  const rows = await pg(db).update(creators).set({ active }).where(eq(creators.id, id)).returning({ id: creators.id });
  return rows.length > 0;
}

export const CREATOR_NO_DELETE = "Loojal on tellimusi, seda ei saa kustutada: müügiaruanne vajab teda. Lülita link välja.";

/** Deletes a creator no order has come through yet; their discount codes stay, without a creator. */
export async function deleteCreator(db: Q, id: string): Promise<FormResult> {
  const [used] = await db.select({ id: orders.id }).from(orders).where(eq(orders.creatorId, id)).limit(1);
  if (used) return fail({ _: CREATOR_NO_DELETE });
  const rows = await pg(db).delete(creators).where(eq(creators.id, id)).returning({ id: creators.id });
  return rows.length ? { ok: true, value: undefined } : fail({ _: "Loojat ei leitud." });
}
