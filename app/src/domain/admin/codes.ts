import { and, desc, eq, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { creators, discountCodes } from "@/db/schema";
import {
  checkField,
  cleanText,
  dateField,
  optionalEurosField,
  fail,
  type FormResult,
  optionalIntField,
  isUniqueViolation,
  optionalLongText,
  optionalUuid,
  parseWith,
} from "./form";
import { pg } from "./db";

// Discount codes. Stored uppercase and unique; exactly one of percent or euros off (the database checks it too).
// "Uses" are paid orders with the code.

export type DiscountCode = typeof discountCodes.$inferSelect;

export const CODE_RE = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

export const codeSchema = z
  .object({
    code: z.preprocess(
      (v) => cleanText(v).toUpperCase(),
      z.string().regex(CODE_RE, "3–32 märki: tähed A–Z, numbrid, - ja _ (nt MARIA10)."),
    ),
    percentOff: optionalIntField(1, 100),
    amountOff: optionalEurosField({ positive: true }),
    creatorId: optionalUuid,
    active: checkField,
    startsAt: dateField(),
    endsAt: dateField(true),
    maxUses: optionalIntField(1, 1_000_000),
    note: optionalLongText(500),
  })
  .superRefine((v, ctx) => {
    if (v.percentOff === null && v.amountOff === null) {
      ctx.addIssue({ code: "custom", path: ["percentOff"], message: "Anna kas protsent või summa eurodes." });
    } else if (v.percentOff !== null && v.amountOff !== null) {
      ctx.addIssue({ code: "custom", path: ["amountOff"], message: "Ainult üks: kas protsent või summa, mitte mõlemad." });
    }
    if (v.startsAt && v.endsAt && v.endsAt < v.startsAt) {
      ctx.addIssue({ code: "custom", path: ["endsAt"], message: "Lõpp ei saa olla enne algust." });
    }
  })
  .transform(({ amountOff, ...v }) => ({ ...v, amountOffCents: amountOff }));

export type CodeInput = z.output<typeof codeSchema>;
export const parseCode = (input: unknown): FormResult<CodeInput> => parseWith(codeSchema, input);

// (written out: in a select from one table drizzle leaves the table name off its columns, and a bare "id" in the
// subquery would be the order's)
const usesSql = sql<number>`(select count(*)::int from "orders" o where o."discount_code_id" = "discount_codes"."id" and o."status" = 'paid')`;

/** Every code the owner made, with its creator's name and its uses (paid orders). The reminders' personal codes stay out. */
export async function listCodes(db: Q) {
  return db
    .select({ code: discountCodes, creatorName: creators.name, uses: usesSql })
    .from(discountCodes)
    .leftJoin(creators, eq(discountCodes.creatorId, creators.id))
    .where(isNull(discountCodes.userId))
    .orderBy(desc(discountCodes.createdAt));
}

export async function getCode(db: Q, id: string) {
  const [row] = await db.select({ code: discountCodes, uses: usesSql }).from(discountCodes).where(eq(discountCodes.id, id)).limit(1);
  return row ?? null;
}

const CODE_TAKEN = { code: "See kood on juba olemas." };

/** Saves (id) or creates (null) a code. The creator must exist. */
export async function saveCode(db: Q, id: string | null, input: CodeInput): Promise<FormResult<{ id: string }>> {
  const [taken] = await db
    .select({ id: discountCodes.id })
    .from(discountCodes)
    .where(id ? and(eq(discountCodes.code, input.code), ne(discountCodes.id, id)) : eq(discountCodes.code, input.code))
    .limit(1);
  if (taken) return fail(CODE_TAKEN);
  if (input.creatorId) {
    const [c] = await db.select({ id: creators.id }).from(creators).where(eq(creators.id, input.creatorId)).limit(1);
    if (!c) return fail({ creatorId: "Loojat ei leitud." });
  }
  try {
    if (id) {
      const rows = await pg(db).update(discountCodes).set(input).where(eq(discountCodes.id, id)).returning({ id: discountCodes.id });
      if (!rows.length) return fail({ _: "Koodi ei leitud." });
      return { ok: true, value: { id } };
    }
    const [row] = await pg(db).insert(discountCodes).values(input).returning({ id: discountCodes.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(CODE_TAKEN);
    throw e;
  }
}

/** Orders keep the code's text (discountCode) when the code itself is deleted. */
export async function deleteCode(db: Q, id: string): Promise<void> {
  await db.delete(discountCodes).where(eq(discountCodes.id, id));
}

/** "10%" / "2,00 €". */
export function codeValueLabel(c: Pick<DiscountCode, "percentOff" | "amountOffCents">): string {
  if (c.percentOff !== null) return `${c.percentOff}%`;
  if (c.amountOffCents !== null) return `${(c.amountOffCents / 100).toFixed(2).replace(".", ",")} €`;
  return "–";
}

// ---------------------------------------------------------------- the list (docs/design/admin.md 6.8)

export const CODE_STATES = ["live", "future", "full", "expired", "off"] as const;
export type CodeState = (typeof CODE_STATES)[number];
export const CODE_STATE_LABEL: Record<CodeState, string> = { live: "Kehtib", future: "Tulekul", full: "Täis", expired: "Aegunud", off: "Väljas" };

/** What a code does at checkout now: switched off first, then its dates, then its uses. */
export function codeState(c: Pick<DiscountCode, "active" | "startsAt" | "endsAt" | "maxUses">, uses: number, now = new Date()): CodeState {
  if (!c.active) return "off";
  if (c.endsAt && c.endsAt < now) return "expired";
  if (c.maxUses !== null && uses >= c.maxUses) return "full";
  if (c.startsAt && c.startsAt > now) return "future";
  return "live";
}

/** "+ Uus kood": made from its text alone, 10 % off and switched off until it is ready. */
export async function createQuickCode(db: Q, text: string): Promise<FormResult<{ id: string }>> {
  const parsed = parseCode({ code: text, percentOff: "10" });
  if (!parsed.ok) return fail({ code: parsed.errors.code ?? Object.values(parsed.errors)[0] ?? "Vigane kood." });
  return saveCode(db, null, parsed.value);
}

export async function setCodeActive(db: Q, id: string, active: boolean): Promise<boolean> {
  const rows = await pg(db).update(discountCodes).set({ active }).where(eq(discountCodes.id, id)).returning({ id: discountCodes.id });
  return rows.length > 0;
}
