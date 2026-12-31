import { and, desc, eq, inArray, isNull, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { packs, posts } from "@/db/schema";
import {
  cleanText,
  dateField,
  fail,
  type FormResult,
  i18nField,
  isUniqueViolation,
  optionalText,
  parseWith,
  slugField,
  statusField,
  tallinnDateString,
} from "./form";
import { pg } from "./db";
import { coverField, followsTitle, slugFromTitle } from "./packs";

// THE SASSY JOURNAL. The body is plain text: a blank line between paragraphs, "## " starts a heading.

export type Post = typeof posts.$inferSelect;

export const postSchema = z.object({
  slug: slugField,
  title: i18nField({ required: true, max: 160 }),
  excerpt: i18nField({ max: 400 }),
  body: i18nField({ max: 60_000 }),
  coverKey: coverField,
  authorName: optionalText(80),
  relatedPackIds: z.preprocess(
    (v) => [...new Set((Array.isArray(v) ? v : typeof v === "string" ? [v] : []).map(cleanText).filter(Boolean))],
    z.array(z.uuid("Vigane pakk.")).max(12, "Kuni 12 seotud pakki."),
  ),
  status: statusField,
  /** Optional: the date shown on the article. Empty keeps the first publish time. */
  publishedOn: dateField(),
});

export type PostInput = z.output<typeof postSchema>;

export const parsePost = (input: unknown): FormResult<PostInput> => parseWith(postSchema, input);

export async function listPosts(db: Q) {
  return db.select().from(posts).orderBy(desc(posts.createdAt));
}

export async function getPost(db: Q, id: string): Promise<Post | null> {
  const [row] = await db.select().from(posts).where(eq(posts.id, id)).limit(1);
  return row ?? null;
}

const SLUG_TAKEN = { slug: "See aadress on juba kasutusel. Vali teine." };

async function postSlugTaken(db: Q, slug: string, exceptId?: string) {
  const [row] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(exceptId ? and(eq(posts.slug, slug), ne(posts.id, exceptId)) : eq(posts.slug, slug))
    .limit(1);
  return !!row;
}

/** Only packs that exist (a pack may have been deleted since the form was opened). */
async function existingPackIds(db: Q, ids: string[]): Promise<string[]> {
  if (!ids.length) return [];
  const found = new Set((await db.select({ id: packs.id }).from(packs).where(inArray(packs.id, ids))).map((r) => r.id));
  return ids.filter((id) => found.has(id));
}

/** Saves (id) or creates (null) an article. publishedAt: the date given, else kept, else now on the first publish. */
export async function savePost(db: Q, id: string | null, input: PostInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  if (await postSlugTaken(db, input.slug, id ?? undefined)) return fail(SLUG_TAKEN);
  const current = id ? await getPost(db, id) : null;
  if (id && !current) return fail({ _: "Artiklit ei leitud." });
  const { publishedOn, ...rest } = input;
  // the same day as saved keeps the saved time (the date field has no time of day)
  const sameDay = publishedOn && current?.publishedAt && tallinnDateString(publishedOn) === tallinnDateString(current.publishedAt);
  const publishedAt = (sameDay ? current.publishedAt : publishedOn) ?? current?.publishedAt ?? (input.status === "published" ? now : null);
  const values = { ...rest, relatedPackIds: await existingPackIds(db, input.relatedPackIds), publishedAt, updatedAt: now };
  try {
    if (id) {
      await db.update(posts).set(values).where(eq(posts.id, id));
      return { ok: true, value: { id } };
    }
    const [row] = await pg(db).insert(posts).values(values).returning({ id: posts.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

export async function deletePost(db: Q, id: string): Promise<void> {
  await db.delete(posts).where(eq(posts.id, id));
}

// ---------------------------------------------------------------- the article editor (docs/design/admin.md 2.3, 6.6)

export const POST_PARTS = ["texts", "meta", "address"] as const;
export type PostPart = (typeof POST_PARTS)[number];
export const POST_DRAFT_PREFIX = "uus-artikkel-";

const postPartSchemas = {
  texts: postSchema.pick({ title: true, excerpt: true, body: true }),
  meta: postSchema.pick({ authorName: true, coverKey: true, relatedPackIds: true, publishedOn: true }),
  address: postSchema.pick({ slug: true }),
} as const;

/** "+ Uus artikkel": an empty draft, opened at once. */
export async function createDraftPost(db: Q, now = new Date()): Promise<{ id: string }> {
  for (;;) {
    const slug = `${POST_DRAFT_PREFIX}${Math.random().toString(36).slice(2, 8)}`;
    try {
      const [row] = await pg(db).insert(posts).values({ slug, status: "draft", createdAt: now, updatedAt: now }).returning({ id: posts.id });
      return row;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
}

/**
 * Saves one part of an article. While it is a draft with no date, its address follows the Estonian title until edited by
 * hand. Answers the address it has now.
 */
export async function updatePostPart(db: Q, id: string, part: PostPart, input: unknown, now = new Date()): Promise<FormResult<{ slug: string }>> {
  const current = await getPost(db, id);
  if (!current) return fail({ _: "Artiklit ei leitud." });
  const parsed = parseWith(postPartSchemas[part] as z.ZodType<Record<string, unknown>>, input);
  if (!parsed.ok) return parsed;
  const set: Record<string, unknown> = { ...parsed.value, updatedAt: now };

  if (part === "address") {
    if (await postSlugTaken(db, set.slug as string, id)) return fail(SLUG_TAKEN);
  } else if (part === "meta") {
    const publishedOn = set.publishedOn as Date | null;
    delete set.publishedOn;
    const sameDay = publishedOn && current.publishedAt && tallinnDateString(publishedOn) === tallinnDateString(current.publishedAt);
    set.publishedAt = (sameDay ? current.publishedAt : publishedOn) ?? current.publishedAt;
    set.relatedPackIds = await existingPackIds(db, set.relatedPackIds as string[]);
  } else if (current.status === "draft" && !current.publishedAt && followsTitle(current.slug, current.title.et, POST_DRAFT_PREFIX)) {
    const base = slugFromTitle((set.title as { et?: string }).et ?? "");
    if (base.length >= 2 && base !== slugFromTitle(current.title.et ?? "")) {
      for (let n = 1; n <= 50; n++) {
        const slug = n === 1 ? base : `${base}-${n}`;
        if (!(await postSlugTaken(db, slug, id))) {
          set.slug = slug;
          break;
        }
      }
    }
  }
  try {
    const [row] = await pg(db).update(posts).set(set).where(eq(posts.id, id)).returning({ slug: posts.slug });
    return { ok: true, value: row };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

/** Empty article drafts (no title, text or cover) made over an hour ago go. */
export async function deleteEmptyDraftPosts(db: Q, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 60 * 60 * 1000);
  const gone = await pg(db)
    .delete(posts)
    .where(
      and(
        eq(posts.status, "draft"),
        isNull(posts.coverKey),
        lt(posts.createdAt, cutoff),
        sql`coalesce(${posts.title}->>'et', '') = ''`,
        sql`coalesce(${posts.body}->>'et', '') = ''`,
      ),
    )
    .returning({ id: posts.id });
  return gone.length;
}
