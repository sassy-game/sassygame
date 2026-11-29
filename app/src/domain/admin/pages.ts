import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { pages } from "@/db/schema";
import { checkField, type FormResult, i18nField, parseWith } from "./form";
import { pg } from "./db";

// The keyed text pages. A material change raises `version`: people who accepted an older version are asked again.

export const PAGE_KEYS = ["terms", "privacy", "refunds"] as const;
export type PageKey = (typeof PAGE_KEYS)[number];
export const isPageKey = (v: unknown): v is PageKey => typeof v === "string" && (PAGE_KEYS as readonly string[]).includes(v);

export const PAGE_LABEL: Record<PageKey, string> = { terms: "Kasutustingimused", privacy: "Privaatsus", refunds: "Ostu- ja tagastustingimused" };

export type Page = typeof pages.$inferSelect;

export const pageSchema = z.object({
  title: i18nField({ required: true, max: 160 }),
  body: i18nField({ required: true, max: 100_000 }),
  material: checkField,
});
export type PageInput = z.output<typeof pageSchema>;
export const parsePage = (input: unknown): FormResult<PageInput> => parseWith(pageSchema, input);

export async function listPages(db: Q): Promise<Page[]> {
  return db.select().from(pages);
}

export async function getPage(db: Q, key: PageKey): Promise<Page | null> {
  const [row] = await db.select().from(pages).where(eq(pages.key, key)).limit(1);
  return row ?? null;
}

/** Saves a page (creating it at version 1); a material change adds 1 to its version. Returns the version now. */
export async function savePage(db: Q, key: PageKey, input: PageInput, now = new Date()): Promise<number> {
  const [row] = await pg(db)
    .insert(pages)
    .values({ key, title: input.title, body: input.body, version: 1, updatedAt: now })
    .onConflictDoUpdate({
      target: pages.key,
      set: { title: input.title, body: input.body, updatedAt: now, version: input.material ? sql`${pages.version} + 1` : sql`${pages.version}` },
    })
    .returning({ version: pages.version });
  return row.version;
}
