import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { posts } from "@/db/schema";
import { createDraftPost, deleteEmptyDraftPosts, getPost, updatePostPart } from "@/domain/admin/posts";
import { canPublish, postChecks, setPostStatus } from "@/domain/admin/publish";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const texts = (title: string, body = "", en = "") => ({ title: { et: title, en, ru: "" }, excerpt: { et: "", en: "", ru: "" }, body: { et: body, en: "", ru: "" } });

describe("article drafts", () => {
  test("a draft is made at once, hidden, with a placeholder address", async () => {
    const { id } = await createDraftPost(db);
    const p = (await getPost(db, id))!;
    expect([p.status, p.title, p.publishedAt]).toEqual(["draft", {}, null]);
    expect(p.slug).toMatch(/^uus-artikkel-/);
  });

  test("the address follows the Estonian title until it is edited by hand or the article is out", async () => {
    const { id } = await createDraftPost(db);
    expect((await updatePostPart(db, id, "texts", texts("Esimene lugu"))).ok).toBe(true);
    expect((await getPost(db, id))!.slug).toBe("esimene-lugu");
    await updatePostPart(db, id, "texts", texts("Esimene õhtu"));
    expect((await getPost(db, id))!.slug).toBe("esimene-ohtu");

    // the same title elsewhere gets "-2"
    const other = await createDraftPost(db);
    await updatePostPart(db, other.id, "texts", texts("Esimene õhtu"));
    expect((await getPost(db, other.id))!.slug).toBe("esimene-ohtu-2");

    // by hand: it stays
    expect((await updatePostPart(db, id, "address", { slug: "minu-lugu" })).ok).toBe(true);
    await updatePostPart(db, id, "texts", texts("Hoopis muu"));
    expect((await getPost(db, id))!.slug).toBe("minu-lugu");

    // published: it stays
    const out = await createDraftPost(db);
    await updatePostPart(db, out.id, "texts", texts("Väljas", "Tekst."));
    expect((await setPostStatus(db, out.id, "published")).ok).toBe(true);
    await updatePostPart(db, out.id, "texts", texts("Väljas juba", "Tekst."));
    expect((await getPost(db, out.id))!.slug).toBe("valjas");
  });

  test("an address another article has is refused", async () => {
    const a = await createDraftPost(db);
    await updatePostPart(db, a.id, "texts", texts("Võetud aadress"));
    const b = await createDraftPost(db);
    const r = await updatePostPart(db, b.id, "address", { slug: "voetud-aadress" });
    expect(r.ok).toBe(false);
  });

  test("the details part keeps only packs that exist and keeps the time when the day is the same", async () => {
    const pack = await makePack(db);
    const { id } = await createDraftPost(db);
    const at = new Date("2026-11-20T09:30:00Z");
    await db.update(posts).set({ publishedAt: at }).where(eq(posts.id, id));
    const r = await updatePostPart(db, id, "meta", {
      publishedOn: "2026-11-20",
      authorName: "Maria",
      coverKey: "",
      relatedPackIds: [pack.id, "8d7c1f7e-0b4a-4c4e-9b55-2a1f3c0d9e11"],
    });
    expect(r.ok).toBe(true);
    const p = (await getPost(db, id))!;
    expect(p.publishedAt?.toISOString()).toBe(at.toISOString());
    expect(p.relatedPackIds).toEqual([pack.id]);
    expect(p.authorName).toBe("Maria");
  });

  test("empty drafts older than an hour go; anything with a title stays", async () => {
    const now = new Date();
    const old = new Date(now.getTime() - 2 * 60 * 60 * 1000);
    const empty = await createDraftPost(db, old);
    const titled = await createDraftPost(db, old);
    await updatePostPart(db, titled.id, "texts", texts("Pooleli"));
    const fresh = await createDraftPost(db, now);
    await deleteEmptyDraftPosts(db, now);
    expect(await getPost(db, empty.id)).toBeNull();
    expect(await getPost(db, titled.id)).not.toBeNull();
    expect(await getPost(db, fresh.id)).not.toBeNull();
  });
});

describe("publishing an article", () => {
  test("an empty draft cannot be published and says why", async () => {
    const { id } = await createDraftPost(db);
    const c = (await postChecks(db, id))!;
    expect(canPublish(c)).toBe(false);
    expect(c.must.filter((m) => !m.ok)).toHaveLength(3);
    const r = await setPostStatus(db, id, "published");
    expect(r.ok).toBe(false);
    expect((await getPost(db, id))!.status).toBe("draft");
  });

  test("with a title and text it publishes, is dated once, and hiding keeps the date", async () => {
    const { id } = await createDraftPost(db);
    await updatePostPart(db, id, "texts", texts("Valmis lugu", "Lõik.", "Ready"));
    const c = (await postChecks(db, id))!;
    expect(canPublish(c)).toBe(true);
    expect(c.warn.some((w) => w.startsWith("Inglise tekst puudub"))).toBe(true);
    expect(c.warn.some((w) => w.startsWith("Vene pealkiri ja tekst puudub"))).toBe(true);

    const first = new Date("2026-11-29T10:00:00Z");
    expect((await setPostStatus(db, id, "published", first)).ok).toBe(true);
    expect((await getPost(db, id))!.publishedAt?.toISOString()).toBe(first.toISOString());
    await setPostStatus(db, id, "draft", new Date("2026-11-30T10:00:00Z"));
    await setPostStatus(db, id, "published", new Date("2026-12-01T10:00:00Z"));
    const p = (await getPost(db, id))!;
    expect([p.status, p.publishedAt?.toISOString()]).toEqual(["published", first.toISOString()]);
  });

  test("a date in the future is a warning, not a block", async () => {
    const { id } = await createDraftPost(db);
    await updatePostPart(db, id, "texts", texts("Tulevikus", "Lõik."));
    await db.update(posts).set({ publishedAt: new Date("2027-01-15T10:00:00Z") }).where(eq(posts.id, id));
    const c = (await postChecks(db, id, new Date("2026-11-29T10:00:00Z")))!;
    expect(canPublish(c)).toBe(true);
    expect(c.warn.some((w) => w.startsWith("Kuupäev on tulevikus"))).toBe(true);
  });
});
