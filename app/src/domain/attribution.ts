import { and, eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { creators } from "@/db/schema";

// Which creator (influencer, podcast) a sale is credited to. Commissions are paid by hand from orders.creator_id.
// Precedence: the creator of the discount code used, else the creator whose link (/r/<slug>) the visitor came through, else nobody.

/** The cookie /r/<slug> sets: the creator's slug, for 30 days. */
export const REF_COOKIE = "sg_ref";
export const REF_MAX_AGE_SEC = 30 * 86_400;

/** A creator slug as it may appear in a link or the cookie. */
export const isCreatorSlug = (v: unknown): v is string => typeof v === "string" && /^[a-z0-9][a-z0-9_-]{0,63}$/.test(v);

/** The precedence on its own: the code's creator, else the link's creator, else null. */
export function attributedCreatorId(input: { codeCreatorId?: string | null; refCreatorId?: string | null }): string | null {
  return input.codeCreatorId ?? input.refCreatorId ?? null;
}

/** The id of an ACTIVE creator with this slug, or null (unknown, inactive, or not a slug at all). */
export async function activeCreatorId(db: Q, slug: unknown): Promise<string | null> {
  if (!isCreatorSlug(slug)) return null;
  const [row] = await db
    .select({ id: creators.id })
    .from(creators)
    .where(and(eq(creators.slug, slug), eq(creators.active, true)))
    .limit(1);
  return row?.id ?? null;
}

/** The creator an order is credited to: the code's creator, else the active creator of the `sg_ref` cookie, else null. */
export async function creatorForOrder(db: Q, input: { codeCreatorId?: string | null; refSlug?: string | null }): Promise<string | null> {
  if (input.codeCreatorId) return input.codeCreatorId;
  return attributedCreatorId({ refCreatorId: await activeCreatorId(db, input.refSlug) });
}
