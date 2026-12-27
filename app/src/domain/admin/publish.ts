import { asc, eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards, packs, posts, scenarios } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { packFingerprint, tryState, type TryState } from "@/domain/play/tried";
import { fail, fmtDate, fmtDateTime, slugField, type FormResult } from "./form";
import { RESERVED_PACK_SLUGS } from "./packs";
import { POST_DRAFT_PREFIX } from "./posts";

// Publishing a pack (docs/design/admin.md, 8): what must hold before customers see it, and what is only worth a warning.
// The dialog shows this list; the server checks it again when the status changes, so nothing half-made reaches the store.

export type Check = { ok: boolean; text: string };
export type PublishChecks = {
  must: Check[];
  warn: string[];
  /** A pack: whether it was played through before it goes live ("Proovi läbi"), when, and where to try it. */
  tried?: { state: TryState; at: string | null; href: string };
};
export type ContentStatus = "draft" | "published" | "archived";

const has = (v: I18n | undefined, l: "et" | "en" | "ru") => !!v?.[l]?.trim();
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

type CardTexts = { type: string; body: I18n; optionA: I18n; optionB: I18n };
/** The parts a card needs in a language (a choice: both options; a guess or deed card with options: all three; else the text). */
function partsOf(c: CardTexts): I18n[] {
  if (c.type === "choice") return [c.optionA, c.optionB];
  if (["guess", "task", "challenge"].includes(c.type) && has(c.optionA, "et")) return [c.body, c.optionA, c.optionB];
  return [c.body];
}

/** What publishing this pack would show customers, checked. Null: no such pack. */
export async function packChecks(db: Q, packId: string): Promise<PublishChecks | null> {
  const [pack] = await db.select().from(packs).where(eq(packs.id, packId)).limit(1);
  if (!pack) return null;
  const must: Check[] = [];
  const warn: string[] = [];

  must.push({ ok: has(pack.title, "et"), text: has(pack.title, "et") ? `Eestikeelne pealkiri: „${pack.title.et}“` : "Eestikeelne pealkiri puudub" });
  const slugOk = slugField.safeParse(pack.slug).success && !RESERVED_PACK_SLUGS.has(pack.slug) && !pack.slug.startsWith("uus-pakk-");
  must.push({ ok: slugOk, text: slugOk ? `Aadress: /packs/${pack.slug}` : "Aadress tuleb pealkirjast: kirjuta enne pealkiri" });

  const missing = { en: 0, ru: 0 };
  if (pack.kind === "scenarios") {
    const rows = await db.select({ title: scenarios.title, steps: scenarios.steps }).from(scenarios).where(eq(scenarios.packId, pack.id)).orderBy(asc(scenarios.position));
    must.push({ ok: rows.length > 0, text: rows.length ? count(rows.length, "stsenaarium", "stsenaariumi") : "Ühtegi stsenaariumi pole" });
    const noEt = rows.filter((s) => !has(s.title, "et")).length;
    if (rows.length) must.push({ ok: noEt === 0, text: noEt ? `${count(noEt, "stsenaariumil", "stsenaariumil")} puudub eestikeelne pealkiri` : "Igal stsenaariumil on eestikeelne pealkiri" });
    const noText = rows.filter((s) => s.steps.length === 0).length;
    if (noText) warn.push(`${count(noText, "stsenaariumil", "stsenaariumil")} on tekst kirjutamata: pärast nuppu „Alustame“ pole midagi lugeda.`);
    for (const s of rows) for (const l of ["en", "ru"] as const) if (![s.title, ...s.steps].every((t) => has(t, l))) missing[l] += 1;
  } else {
    const rows = await db.select({ type: cards.type, body: cards.body, optionA: cards.optionA, optionB: cards.optionB }).from(cards).where(eq(cards.packId, pack.id));
    must.push({ ok: rows.length > 0, text: rows.length ? count(rows.length, "kaart", "kaarti") : "Ühtegi kaarti pole" });
    const noEt = rows.filter((c) => !partsOf(c).every((t) => has(t, "et"))).length;
    if (rows.length) must.push({ ok: noEt === 0, text: noEt ? `${count(noEt, "kaardil", "kaardil")} puudub eesti tekst` : "Igal kaardil on eesti tekst" });
    for (const c of rows) for (const l of ["en", "ru"] as const) if (!partsOf(c).every((t) => has(t, l))) missing[l] += 1;
  }

  if (!pack.coverKey) warn.push("Kaanepilti pole: poes näidatakse maailma värvi.");
  const unit = pack.kind === "scenarios" ? ["stsenaarium", "stsenaariumi"] : ["kaart", "kaarti"];
  for (const [l, name] of [
    ["en", "Inglise"],
    ["ru", "Vene"],
  ] as const) {
    const parts = [!has(pack.title, l) ? "pealkiri" : null, missing[l] ? count(missing[l], unit[0], unit[1]) : null].filter(Boolean);
    if (parts.length) warn.push(`${name} tekst puudub: ${parts.join(", ")}. Neile näidatakse eesti teksti.`);
  }
  const tried = { state: tryState(pack, await packFingerprint(db, pack)), at: pack.triedAt ? fmtDateTime(pack.triedAt) : null, href: `/et/play/${pack.slug}` };
  return { must, warn, tried };
}

export const canPublish = (c: PublishChecks) => c.must.every((m) => m.ok);

/**
 * Changes a pack's status. Publishing checks the pack first and refuses with the first thing missing; the first publish
 * sets publishedAt, later ones keep it.
 */
export async function setPackStatus(db: Q, packId: string, status: ContentStatus, now = new Date()): Promise<FormResult<ContentStatus>> {
  const [pack] = await db.select({ id: packs.id, publishedAt: packs.publishedAt }).from(packs).where(eq(packs.id, packId)).limit(1);
  if (!pack) return fail({ _: "Pakki ei leitud." });
  if (status === "published") {
    const checks = await packChecks(db, pack.id);
    const first = checks?.must.find((m) => !m.ok);
    if (first) return fail({ _: `Ei saa avaldada: ${first.text.charAt(0).toLowerCase()}${first.text.slice(1)}.` });
  }
  await db
    .update(packs)
    .set({ status, publishedAt: pack.publishedAt ?? (status === "published" ? now : null), updatedAt: now })
    .where(eq(packs.id, pack.id));
  return { ok: true, value: status };
}

// ---------------------------------------------------------------- articles

/** What publishing this article would show readers, checked. Null: no such article. */
export async function postChecks(db: Q, postId: string, now = new Date()): Promise<PublishChecks | null> {
  const [post] = await db.select().from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) return null;
  const must: Check[] = [];
  const warn: string[] = [];
  must.push({ ok: has(post.title, "et"), text: has(post.title, "et") ? `Eestikeelne pealkiri: „${post.title.et}“` : "Eestikeelne pealkiri puudub" });
  const slugOk = slugField.safeParse(post.slug).success && !post.slug.startsWith(POST_DRAFT_PREFIX);
  must.push({ ok: slugOk, text: slugOk ? `Aadress: /journal/${post.slug}` : "Aadress tuleb pealkirjast: kirjuta enne pealkiri" });
  must.push({ ok: has(post.body, "et"), text: has(post.body, "et") ? "Eestikeelne tekst on olemas" : "Eestikeelne tekst puudub" });
  if (post.publishedAt && post.publishedAt > now) warn.push(`Kuupäev on tulevikus: artikkel ilmub ${fmtDate(post.publishedAt)}.`);
  if (!post.coverKey) warn.push("Kaanepilti pole.");
  for (const [l, name] of [
    ["en", "Inglise"],
    ["ru", "Vene"],
  ] as const) {
    const parts = [!has(post.title, l) ? "pealkiri" : null, !has(post.body, l) ? "tekst" : null].filter(Boolean);
    if (parts.length) warn.push(`${name} ${parts.join(" ja ")} puudub. Neile näidatakse eesti teksti.`);
  }
  return { must, warn };
}

/** Publishes or hides an article. Publishing checks it first; the first publish (with no date set) dates it now. */
export async function setPostStatus(db: Q, postId: string, status: ContentStatus, now = new Date()): Promise<FormResult<ContentStatus>> {
  const [post] = await db.select({ id: posts.id, publishedAt: posts.publishedAt }).from(posts).where(eq(posts.id, postId)).limit(1);
  if (!post) return fail({ _: "Artiklit ei leitud." });
  if (status === "published") {
    const first = (await postChecks(db, post.id, now))?.must.find((m) => !m.ok);
    if (first) return fail({ _: `Ei saa avaldada: ${first.text.charAt(0).toLowerCase()}${first.text.slice(1)}.` });
  }
  await db
    .update(posts)
    .set({ status, publishedAt: post.publishedAt ?? (status === "published" ? now : null), updatedAt: now })
    .where(eq(posts.id, post.id));
  return { ok: true, value: status };
}
