import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs, posts } from "@/db/schema";
import type { Pack } from "./packs";

// THE SASSY JOURNAL: reading published posts. A post is public when it is published and its publish time has come
// (a post published with a future date waits until then).

export type Post = typeof posts.$inferSelect;

const visible = (now: Date) => and(eq(posts.status, "published"), or(isNull(posts.publishedAt), lte(posts.publishedAt, now)));
const newestFirst = [desc(sql`coalesce(${posts.publishedAt}, ${posts.createdAt})`), desc(posts.createdAt)];

/** Published posts, newest first. */
export async function listPublishedPosts(db: Q, opts: { limit?: number; now?: Date } = {}): Promise<Post[]> {
  const query = db
    .select()
    .from(posts)
    .where(visible(opts.now ?? new Date()))
    .orderBy(...newestFirst);
  return opts.limit ? query.limit(opts.limit) : query;
}

/** A published post by slug, or null (unknown, draft, archived or not yet due). */
export async function getPublishedPost(db: Q, slug: string, now = new Date()): Promise<Post | null> {
  const [row] = await db
    .select()
    .from(posts)
    .where(and(eq(posts.slug, slug), visible(now)))
    .limit(1);
  return row ?? null;
}

/** Slugs and change times of every published post (the sitemap). */
export async function publishedPostSlugs(db: Q, now = new Date()): Promise<{ slug: string; updatedAt: Date }[]> {
  return db
    .select({ slug: posts.slug, updatedAt: posts.updatedAt })
    .from(posts)
    .where(visible(now))
    .orderBy(...newestFirst);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The post's related packs that are published, in the order the post lists them. */
export async function relatedPacks(db: Q, post: Pick<Post, "relatedPackIds">): Promise<Pack[]> {
  const ids = [...new Set((post.relatedPackIds ?? []).filter((id) => typeof id === "string" && UUID.test(id)))];
  if (!ids.length) return [];
  const rows = await db
    .select()
    .from(packs)
    .where(and(inArray(packs.id, ids), eq(packs.status, "published")));
  const byId = new Map(rows.map((p) => [p.id, p]));
  return ids.map((id) => byId.get(id)).filter((p): p is Pack => !!p);
}
