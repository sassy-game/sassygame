import { and, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, notExists, or, sql, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import { z } from "zod";
import type { Q } from "@/db/client";
import { discountCodes, mailLog, orders, settings, users } from "@/db/schema";
import { pg } from "./admin/db";
import { checkField, intField, parseWith, tallinnDayStart, type FormResult } from "./admin/form";
import type { DiscountCode } from "./discounts";
import { GIFT_ALPHABET } from "./gift-cards";

// The two letters about a purchase that was started and not finished (canvas "E-mails", boards 4, 5 and 17). They are
// offers in the eyes of the law, so only people who asked for offers get them. The first comes a day after; the second,
// with a personal discount code, some days after the first; the owner can switch either off (Maria, 29.12: both on). Buying anything, or a
// newer unfinished purchase, ends the series, and one person gets at most one series in two weeks.
// Days are Tallinn's days: "after 1 day" is the evening of the next day, however late the purchase was started.

export const REMINDER_KINDS = ["remind1", "remind2"] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];
export const isReminderKind = (v: unknown): v is ReminderKind => typeof v === "string" && (REMINDER_KINDS as readonly string[]).includes(v);

export type ReminderSettings = {
  /** `days`: after the unfinished purchase. */
  remind1: { on: boolean; days: number };
  /** `days`: after the first reminder; `validDays`: how long its code works. */
  remind2: { on: boolean; days: number; percent: number; validDays: number };
};

export const REMINDER_DEFAULTS: ReminderSettings = {
  remind1: { on: true, days: 1 },
  remind2: { on: true, days: 3, percent: 10, validDays: 3 },
};

/** What the owner can choose, in steps. */
export const REMINDER_LIMITS = {
  days: { min: 1, max: 14, step: 1 },
  percent: { min: 5, max: 50, step: 5 },
  validDays: { min: 1, max: 14, step: 1 },
} as const;

const KEY = "mail_reminders";
const L = REMINDER_LIMITS;
const within = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);

export function parseReminderSettings(value: unknown): ReminderSettings {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const { remind1, remind2 } = REMINDER_DEFAULTS;
  return {
    remind1: z.object({ on: z.boolean().catch(remind1.on), days: within(L.days).catch(remind1.days) }).catch(remind1).parse(v.remind1),
    remind2: z
      .object({
        on: z.boolean().catch(remind2.on),
        days: within(L.days).catch(remind2.days),
        percent: within(L.percent).catch(remind2.percent),
        validDays: within(L.validDays).catch(remind2.validDays),
      })
      .catch(remind2)
      .parse(v.remind2),
  };
}

export async function loadReminderSettings(db: Q): Promise<ReminderSettings> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, KEY)).limit(1);
  return parseReminderSettings(row?.value);
}

async function save(db: Q, value: ReminderSettings, now = new Date()): Promise<void> {
  await pg(db).insert(settings).values({ key: KEY, value, updatedAt: now }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } });
}

const required = (limits: { min: number; max: number }) => intField(limits.min, limits.max);
const FORMS = {
  remind1: z.object({ on: checkField, days: required(L.days) }),
  remind2: z.object({ on: checkField, days: required(L.days), percent: required(L.percent), validDays: required(L.validDays) }),
};

/** One reminder's settings as typed in its form, over the others as they are. */
export function readReminderForm(kind: ReminderKind, input: unknown, current: ReminderSettings): FormResult<ReminderSettings> {
  const r = parseWith(FORMS[kind], input);
  return r.ok ? { ok: true, value: { ...current, [kind]: r.value } } : r;
}

export async function saveReminderForm(db: Q, kind: ReminderKind, input: unknown): Promise<FormResult> {
  const r = readReminderForm(kind, input, await loadReminderSettings(db));
  if (!r.ok) return r;
  await save(db, r.value);
  return { ok: true, value: undefined };
}

/** The switch in the list of letters. */
export async function switchReminder(db: Q, kind: ReminderKind, on: boolean): Promise<void> {
  const all = await loadReminderSettings(db);
  await save(db, { ...all, [kind]: { ...all[kind], on } });
}

// ---------------------------------------------------------------- who gets one today

/** A letter whose day passed unsent (the run failed, the day's letters were used up) may still go this many days later. */
const CATCH_UP_DAYS = 3;
/** One person gets a new first reminder at most this often. */
export const SERIES_DAYS = 14;

const columns = { order: orders, person: { id: users.id, email: users.email, locale: users.locale, mailToken: users.mailToken } };
export type Reminded = { order: typeof orders.$inferSelect; person: { id: string; email: string; locale: string; mailToken: string } };

const UNFINISHED = ["pending", "failed", "cancelled"] as const;
const keyOf = (kind: ReminderKind, id: SQL | typeof orders.id) => sql`${`${kind}:`} || ${id}::text`;

/** An unfinished purchase of packs by someone who wants offers and has bought nothing since. */
function unfinished(db: Q): SQL[] {
  const paid = alias(orders, "paid");
  return [
    eq(orders.kind, "packs"),
    inArray(orders.status, [...UNFINISHED]),
    isNotNull(users.offersConsentAt),
    notExists(
      db
        .select({ one: sql`1` })
        .from(paid)
        .where(and(eq(paid.userId, orders.userId), gte(paid.paidAt, orders.createdAt))),
    ),
  ];
}

/** Not sent yet, and still worth trying. */
const unsent = (attempts: number) => or(isNull(mailLog.id), and(inArray(mailLog.status, ["failed", "sending"]), lt(mailLog.attempts, attempts)))!;

/** The unfinished purchases whose first reminder goes out now: each person's newest one, begun `days` days ago. */
export async function dueFirst(db: Q, days: number, opts: { attempts: number; limit: number }, now = new Date()): Promise<Reminded[]> {
  const newer = alias(orders, "newer");
  const earlier = alias(orders, "earlier");
  const log = alias(mailLog, "earlier_log");
  const lately = new Date(now.getTime() - SERIES_DAYS * 86_400_000);
  return db
    .select(columns)
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .leftJoin(mailLog, eq(mailLog.key, keyOf("remind1", orders.id)))
    .where(
      and(
        ...unfinished(db),
        lt(orders.createdAt, tallinnDayStart(now, 1 - days)),
        gte(orders.createdAt, tallinnDayStart(now, 1 - days - CATCH_UP_DAYS)),
        unsent(opts.attempts),
        notExists(
          db
            .select({ one: sql`1` })
            .from(newer)
            .where(and(eq(newer.userId, orders.userId), eq(newer.kind, "packs"), gt(newer.createdAt, orders.createdAt))),
        ),
        notExists(
          db
            .select({ one: sql`1` })
            .from(earlier)
            .innerJoin(log, eq(log.key, sql`'remind1:' || ${earlier.id}::text`))
            .where(and(eq(earlier.userId, orders.userId), eq(log.status, "sent"), gte(log.sentAt, lately))),
        ),
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(opts.limit);
}

/**
 * The purchases whose second reminder goes out now: `days` days after the first, still unfinished, for one pack (a
 * bundle takes no codes) and without a discount already. Not when the person has begun buying another pack since, nor
 * on a day they are trying again themselves.
 */
export async function dueSecond(db: Q, days: number, opts: { attempts: number; limit: number }, now = new Date()): Promise<Reminded[]> {
  const first = alias(mailLog, "first");
  const newer = alias(orders, "newer");
  return db
    .select(columns)
    .from(orders)
    .innerJoin(users, eq(orders.userId, users.id))
    .innerJoin(first, eq(first.key, keyOf("remind1", orders.id)))
    .leftJoin(mailLog, eq(mailLog.key, keyOf("remind2", orders.id)))
    .where(
      and(
        ...unfinished(db),
        isNotNull(orders.packId),
        isNull(orders.discountCode),
        eq(first.status, "sent"),
        lt(first.sentAt, tallinnDayStart(now, 1 - days)),
        gte(first.sentAt, tallinnDayStart(now, 1 - days - CATCH_UP_DAYS)),
        unsent(opts.attempts),
        notExists(
          db
            .select({ one: sql`1` })
            .from(newer)
            .where(
              and(
                eq(newer.userId, orders.userId),
                eq(newer.kind, "packs"),
                gt(newer.createdAt, orders.createdAt),
                or(sql`${newer.packId} is distinct from ${orders.packId}`, gte(newer.createdAt, tallinnDayStart(now))),
              ),
            ),
        ),
      ),
    )
    .orderBy(desc(orders.createdAt))
    .limit(opts.limit);
}

// ---------------------------------------------------------------- the personal code

/** "TULE-7K4M": without the characters that are easily mixed up. It works for one person only, so it can be short. */
export function newPersonalCode(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `TULE-${[...bytes].map((b) => GIFT_ALPHABET[b % GIFT_ALPHABET.length]).join("")}`;
}

/** The last moment a code made now works: the end of the day `validDays` days from today. */
export const codeEnd = (now: Date, validDays: number) => new Date(tallinnDayStart(now, validDays + 1).getTime() - 1);

/** This person's code for this pack: a new one, or the one a failed letter was to carry, with today's discount and dates. */
export async function personalCode(db: Q, d: { userId: string; packId: string; percent: number; validDays: number }, now = new Date()): Promise<DiscountCode> {
  const values = { percentOff: d.percent, endsAt: codeEnd(now, d.validDays) };
  const [open] = await db
    .select()
    .from(discountCodes)
    .where(and(eq(discountCodes.userId, d.userId), eq(discountCodes.packId, d.packId), eq(discountCodes.active, true), gt(discountCodes.endsAt, now)))
    .limit(1);
  if (open) {
    const [row] = await pg(db).update(discountCodes).set(values).where(eq(discountCodes.id, open.id)).returning();
    return row;
  }
  for (let i = 0; i < 5; i++) {
    const [row] = await pg(db)
      .insert(discountCodes)
      .values({ ...values, code: newPersonalCode(), userId: d.userId, packId: d.packId, maxUses: 1, note: "Meeldetuletus soodustusega", createdAt: now })
      .onConflictDoNothing({ target: discountCodes.code })
      .returning();
    if (row) return row;
  }
  throw new Error("no free personal code");
}

/** Personal codes that ended over three months ago; their orders keep the code's text. */
export async function sweepPersonalCodes(db: Q, now = new Date()): Promise<number> {
  const old = new Date(now.getTime() - 90 * 86_400_000);
  const gone = await pg(db)
    .delete(discountCodes)
    .where(and(isNotNull(discountCodes.userId), lt(discountCodes.endsAt, old)))
    .returning({ id: discountCodes.id });
  return gone.length;
}
