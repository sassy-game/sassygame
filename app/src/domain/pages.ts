import { eq, inArray } from "drizzle-orm";
import type { Q } from "@/db/client";
import { pages } from "@/db/schema";

// Keyed text pages (the pages table). Only the legal pages are public: /<locale>/legal/<key>.

export type Page = typeof pages.$inferSelect;

export const LEGAL_KEYS = ["terms", "privacy", "refunds"] as const;
export type LegalKey = (typeof LEGAL_KEYS)[number];

export const isLegalKey = (v: unknown): v is LegalKey => typeof v === "string" && (LEGAL_KEYS as readonly string[]).includes(v);

/** A legal page, or null when the key is not a legal page or has no row yet. */
export async function getLegalPage(db: Q, key: string): Promise<Page | null> {
  if (!isLegalKey(key)) return null;
  const [row] = await db.select().from(pages).where(eq(pages.key, key)).limit(1);
  return row ?? null;
}

/** The legal pages that exist, in LEGAL_KEYS order (the sitemap). */
export async function legalPageList(db: Q): Promise<{ key: LegalKey; updatedAt: Date }[]> {
  const rows = await db
    .select({ key: pages.key, updatedAt: pages.updatedAt })
    .from(pages)
    .where(inArray(pages.key, [...LEGAL_KEYS]));
  const byKey = new Map(rows.map((r) => [r.key, r.updatedAt]));
  return LEGAL_KEYS.filter((k) => byKey.has(k)).map((key) => ({ key, updatedAt: byKey.get(key)! }));
}
