import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { creators } from "@/db/schema";
import { normalizeEmail } from "@/domain/email";
import { checkField, cleanText, fail, type FormResult, intField, isUniqueViolation, optionalLongText, parseWith, slugField } from "./form";
import { pg } from "./db";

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

const SLUG_TAKEN = { slug: "See slug on juba kasutusel." };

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
