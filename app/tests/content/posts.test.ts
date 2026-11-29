import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { pages, posts } from "@/db/schema";
import { getLegalPage, isLegalKey, legalPageList } from "@/domain/pages";
import { getPublishedPost, listPublishedPosts, publishedPostSlugs, relatedPacks } from "@/domain/posts";
import { makePack, makeTestDb, tx } from "../helpers/db";

const day = 86_400_000;
const now = new Date("2026-11-20T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * day);

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
  await db.insert(posts).values([
    { slug: "older", title: tx("Older"), status: "published", publishedAt: ago(10) },
    { slug: "newest", title: tx("Newest"), status: "published", publishedAt: ago(1) },
    { slug: "middle", title: tx("Middle"), status: "published", publishedAt: ago(5) },
    { slug: "draft", title: tx("Draft"), status: "draft", publishedAt: ago(2) },
    { slug: "archived", title: tx("Archived"), status: "archived", publishedAt: ago(3) },
    { slug: "scheduled", title: tx("Scheduled"), status: "published", publishedAt: new Date(now.getTime() + day) },
  ]);
});

describe("journal posts", () => {
  test("lists published posts only, newest first", async () => {
    const list = await listPublishedPosts(db, { now });
    expect(list.map((p) => p.slug)).toEqual(["newest", "middle", "older"]);
  });

  test("the limit gives the latest ones (home teaser)", async () => {
    const list = await listPublishedPosts(db, { now, limit: 2 });
    expect(list.map((p) => p.slug)).toEqual(["newest", "middle"]);
  });

  test("drafts, archived, scheduled and unknown posts are not found", async () => {
    expect((await getPublishedPost(db, "middle", now))?.slug).toBe("middle");
    for (const slug of ["draft", "archived", "scheduled", "nope"]) expect(await getPublishedPost(db, slug, now)).toBeNull();
  });

  test("a scheduled post appears once its time has come", async () => {
    expect((await getPublishedPost(db, "scheduled", new Date(now.getTime() + 2 * day)))?.slug).toBe("scheduled");
  });

  test("the sitemap list holds exactly the published posts", async () => {
    expect((await publishedPostSlugs(db, now)).map((p) => p.slug)).toEqual(["newest", "middle", "older"]);
  });

  test("related packs: published only, in the post's order, bad ids ignored", async () => {
    const a = await makePack(db);
    const b = await makePack(db);
    const hidden = await makePack(db, { status: "draft" });
    const packs = await relatedPacks(db, { relatedPackIds: [b.id, "not-a-uuid", hidden.id, a.id, b.id, "00000000-0000-4000-8000-000000000000"] });
    expect(packs.map((p) => p.id)).toEqual([b.id, a.id]);
    expect(await relatedPacks(db, { relatedPackIds: [] })).toEqual([]);
  });
});

describe("legal pages", () => {
  test("only terms, privacy and refunds are legal pages", async () => {
    await db.insert(pages).values([
      { key: "terms", title: tx("Terms"), body: tx("Text"), version: 2 },
      { key: "privacy", title: tx("Privacy"), body: tx("Text") },
      { key: "secret", title: tx("Internal"), body: tx("Text") },
    ]);
    expect((await getLegalPage(db, "terms"))?.version).toBe(2);
    expect(await getLegalPage(db, "refunds")).toBeNull();
    expect(await getLegalPage(db, "secret")).toBeNull();
    expect(isLegalKey("secret")).toBe(false);
    expect((await legalPageList(db)).map((p) => p.key)).toEqual(["terms", "privacy"]);
  });
});
