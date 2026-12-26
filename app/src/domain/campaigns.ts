import { and, asc, count, desc, eq, inArray, isNotNull, isNull, like, lt, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { campaigns, mailLog, users } from "@/db/schema";
import { cleanText, fail, i18nField, optionalUuid, parseWith, type FieldErrors, type FormResult } from "./admin/form";
import { pg } from "./admin/db";
import { BLOCK_KINDS, isTarget, MAX_BLOCKS, MAX_PACKS, TEXT_MAX, type BlockKind, type CampaignBlock, type Target } from "./campaign-blocks";
import { parsePlaceValue } from "./site-photos";
import type { I18n } from "@/i18n/field";

// The owner's own letters (admin, Kirjad, "Sinu kirjutatud"): offers and new games, to everyone who asked for offers. She
// puts one together from parts; it is a draft that saves itself until she sends it, and cannot be changed after that.
// How it becomes a letter and how it goes out is server/mails/campaign.ts.

export type Campaign = typeof campaigns.$inferSelect;
export type CampaignContent = { subject: I18n; preheader: I18n; blocks: CampaignBlock[] };

// ---------------------------------------------------------------- the form

const headSchema = z.object({ subject: i18nField({ max: TEXT_MAX.subject }), preheader: i18nField({ max: TEXT_MAX.preheader }) });

const target = z.string().refine(isTarget, "Vali leht nimekirjast.").transform((v) => v as Target);
const photoField = z.string().refine((v) => {
  const p = parsePlaceValue(v);
  return !!p && !("none" in p);
}, "Vali pilt.");

const blockSchemas = {
  picture: z.object({ photo: photoField, to: target }),
  heading: z.object({ text: i18nField({ max: TEXT_MAX.heading }) }),
  text: z.object({ text: i18nField({ max: TEXT_MAX.text }) }),
  packs: z.object({
    packIds: z.preprocess(
      (v) => [...new Set((Array.isArray(v) ? v : []).map(cleanText))],
      z.array(z.uuid("Vigane mäng.")).max(MAX_PACKS, `Kuni ${MAX_PACKS} mängu ühes osas.`),
    ),
  }),
  code: z.object({ codeId: optionalUuid }),
  button: z.object({ label: i18nField({ max: TEXT_MAX.button }), to: target }),
} satisfies Record<BlockKind, z.ZodType>;

const KEY = /^[a-z0-9]{1,16}$/;
const isKind = (v: unknown): v is BlockKind => typeof v === "string" && (BLOCK_KINDS as readonly string[]).includes(v);

/**
 * The editor's form: `order[]` lists the parts from the top, and each part's fields are named "b.<part>.<field>". A part
 * may be unfinished (no text yet, no code chosen): it is saved, and left out of the letter.
 */
export function parseCampaign(input: unknown): FormResult<CampaignContent> {
  const head = parseWith(headSchema, input);
  const errors: FieldErrors = head.ok ? {} : { ...head.errors };
  const { order, b } = (input ?? {}) as { order?: unknown; b?: Record<string, unknown> };
  const keys = [...new Set(Array.isArray(order) ? order : [])].filter((k): k is string => typeof k === "string" && KEY.test(k));
  if (keys.length > MAX_BLOCKS) errors._ = `Ühes kirjas saab olla kuni ${MAX_BLOCKS} osa.`;
  const blocks: CampaignBlock[] = [];
  for (const id of keys.slice(0, MAX_BLOCKS)) {
    const raw = b && Object.hasOwn(b, id) ? (b[id] as Record<string, unknown> | null) : null;
    const is = raw?.is;
    if (!isKind(is)) continue;
    const r = parseWith(blockSchemas[is] as z.ZodType<object>, raw);
    if (r.ok) blocks.push({ id, is, ...r.value } as CampaignBlock);
    else for (const [field, message] of Object.entries(r.errors)) errors[`b.${id}.${field}`] = message;
  }
  if (!head.ok || Object.keys(errors).length) return fail(errors);
  return { ok: true, value: { ...head.value, blocks } };
}

// ---------------------------------------------------------------- drafts

/** What a new letter starts with, so the page is never empty: a picture, a heading, a text and a button. */
const STARTER: CampaignBlock[] = [
  { id: "a1", is: "picture", photo: "photo:closeness", to: "store" },
  { id: "a2", is: "heading", text: {} },
  { id: "a3", is: "text", text: {} },
  { id: "a4", is: "button", label: { et: "Vali mäng", en: "Choose a game", ru: "Выбрать игру" }, to: "store" },
];

export async function createCampaign(db: Q, now = new Date()): Promise<{ id: string }> {
  const [row] = await pg(db).insert(campaigns).values({ blocks: STARTER, createdAt: now, updatedAt: now }).returning({ id: campaigns.id });
  return row;
}

export async function getCampaign(db: Q, id: string): Promise<Campaign | null> {
  const [row] = await db.select().from(campaigns).where(eq(campaigns.id, id)).limit(1);
  return row ?? null;
}

/** On their way first, then drafts, then the ones that went; the newest of each first. */
export const listCampaigns = (db: Q) =>
  db
    .select()
    .from(campaigns)
    .orderBy(sql`case ${campaigns.status} when 'sending' then 0 when 'draft' then 1 else 2 end`, desc(campaigns.updatedAt))
    .limit(100);

const NOT_A_DRAFT = { _: "See kiri on juba saadetud, seda enam muuta ei saa. Laadi leht uuesti." };

export async function saveCampaign(db: Q, id: string, input: unknown, now = new Date()): Promise<FormResult> {
  const r = parseCampaign(input);
  if (!r.ok) return r;
  const rows = await pg(db)
    .update(campaigns)
    .set({ ...r.value, updatedAt: now })
    .where(and(eq(campaigns.id, id), eq(campaigns.status, "draft")))
    .returning({ id: campaigns.id });
  return rows.length ? { ok: true, value: undefined } : fail(NOT_A_DRAFT);
}

/** A new draft with everything another letter says. */
export async function copyCampaign(db: Q, id: string, now = new Date()): Promise<{ id: string } | null> {
  const from = await getCampaign(db, id);
  if (!from) return null;
  const { subject, preheader, blocks } = from;
  // a moment later than it was made, so it never counts as opened and left empty
  const [row] = await pg(db).insert(campaigns).values({ subject, preheader, blocks, createdAt: now, updatedAt: new Date(now.getTime() + 1) }).returning({ id: campaigns.id });
  return row;
}

/** Only a draft can be deleted: a letter that went out stays in the list. */
export async function deleteCampaign(db: Q, id: string): Promise<boolean> {
  return (await pg(db).delete(campaigns).where(and(eq(campaigns.id, id), eq(campaigns.status, "draft"))).returning({ id: campaigns.id })).length > 0;
}

/** Drafts opened by "+ Uus kiri" and never touched go away after an hour. */
export async function deleteUntouchedCampaigns(db: Q, now = new Date()): Promise<void> {
  const hourAgo = new Date(now.getTime() - 3_600_000);
  await db.delete(campaigns).where(and(eq(campaigns.status, "draft"), eq(campaigns.updatedAt, campaigns.createdAt), lt(campaigns.createdAt, hourAgo)));
}

// ---------------------------------------------------------------- sending

/** A letter that failed is tried once more, the next morning. */
const TRIES = 2;

const logKey = (campaignId: string) => sql`${`campaign:${campaignId}:`}::text || ${users.id}::text`;
export const campaignKey = (campaignId: string, userId: string) => `campaign:${campaignId}:${userId}`;

export type CampaignReader = Pick<typeof users.$inferSelect, "id" | "email" | "locale" | "mailToken">;

/** Who still wants offers and has not got this letter, those who asked first going first. */
export async function dueReaders(db: Q, c: Pick<Campaign, "id" | "startedAt">, limit: number): Promise<CampaignReader[]> {
  if (!c.startedAt) return [];
  return db
    .select({ id: users.id, email: users.email, locale: users.locale, mailToken: users.mailToken })
    .from(users)
    .leftJoin(mailLog, eq(mailLog.key, logKey(c.id)))
    .where(
      and(
        isNotNull(users.offersConsentAt),
        lte(users.offersConsentAt, c.startedAt),
        or(isNull(mailLog.id), and(inArray(mailLog.status, ["failed", "sending"]), lt(mailLog.attempts, TRIES))),
      ),
    )
    .orderBy(asc(users.offersConsentAt), asc(users.id))
    .limit(limit);
}

/** Asked again right before each letter: the person still wants offers, and the owner has not stopped it. */
export async function stillGoes(db: Q, campaignId: string, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ id: users.id })
    .from(users)
    .innerJoin(campaigns, and(eq(campaigns.id, campaignId), eq(campaigns.status, "sending")))
    .where(and(eq(users.id, userId), isNotNull(users.offersConsentAt)))
    .limit(1);
  return !!row;
}

/** From a draft to on its way. False when it was sent already (two taps, two windows). */
export async function markSending(db: Q, id: string, recipients: number, now: Date): Promise<boolean> {
  const rows = await pg(db)
    .update(campaigns)
    .set({ status: "sending", startedAt: now, recipients, updatedAt: now })
    .where(and(eq(campaigns.id, id), eq(campaigns.status, "draft")))
    .returning({ id: campaigns.id });
  return rows.length > 0;
}

/** Counts the letters that have gone; `done`: nobody is left to send it to. */
export async function noteProgress(db: Q, id: string, done: boolean, now: Date): Promise<void> {
  const [row] = await db
    .select({ n: count() })
    .from(mailLog)
    .where(and(eq(mailLog.kind, "campaign"), eq(mailLog.status, "sent"), like(mailLog.key, `campaign:${id}:%`)));
  await db.update(campaigns).set({ sentCount: Number(row.n) }).where(eq(campaigns.id, id));
  if (done) await db.update(campaigns).set({ status: "sent", finishedAt: now, updatedAt: now }).where(and(eq(campaigns.id, id), eq(campaigns.status, "sending")));
}

/** The letters that have not gone yet stay unsent. */
export async function stopCampaign(db: Q, id: string, now = new Date()): Promise<boolean> {
  const rows = await pg(db)
    .update(campaigns)
    .set({ status: "stopped", finishedAt: now, updatedAt: now })
    .where(and(eq(campaigns.id, id), eq(campaigns.status, "sending")))
    .returning({ id: campaigns.id });
  return rows.length > 0;
}

export const sendingCampaigns = (db: Q) => db.select().from(campaigns).where(eq(campaigns.status, "sending")).orderBy(asc(campaigns.startedAt));
