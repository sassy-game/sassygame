import { z } from "zod";
import type { I18n } from "@/i18n/field";
import { parseEuros } from "@/lib/money";

// Shared rules for the admin's forms: reading a FormData into a plain object, the zod pieces every form uses, and the
// shape a validation result takes. Pure (no database, no Node APIs). Messages are Estonian: the admin is Estonian only.

/** What a form action hands back: success with a note, or the messages per field ("slug", "title.et", "_" = the form). */
export type FormResult<T = undefined> = { ok: true; value: T; message?: string } | { ok: false; errors: FieldErrors };
export type FieldErrors = Record<string, string>;

export const fail = (errors: FieldErrors): { ok: false; errors: FieldErrors } => ({ ok: false, errors });
export const formError = (message: string) => fail({ _: message });

/**
 * A FormData as a nested plain object: "title.et" becomes { title: { et } }, a name ending in "[]" collects every value
 * in order ("steps.et[]" → { steps: { et: [...] } }). Files and Next's own "$ACTION_" fields are left out.
 */
export function formObject(fd: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [rawKey, value] of fd.entries()) {
    if (typeof value !== "string" || rawKey.startsWith("$ACTION")) continue;
    const multi = rawKey.endsWith("[]");
    const parts = (multi ? rawKey.slice(0, -2) : rawKey).split(".");
    if (parts.includes("__proto__")) continue;
    let node = out;
    for (const part of parts.slice(0, -1)) {
      const next = node[part];
      node = (typeof next === "object" && next !== null && !Array.isArray(next) ? next : (node[part] = {})) as Record<string, unknown>;
    }
    const last = parts[parts.length - 1];
    if (multi) {
      const list = Array.isArray(node[last]) ? (node[last] as string[]) : (node[last] = []);
      (list as string[]).push(value);
    } else node[last] = value;
  }
  return out;
}

/** zod's issues as one message per field path (the first one wins). */
export function issuesToErrors(error: z.ZodError): FieldErrors {
  const errors: FieldErrors = {};
  for (const issue of error.issues) {
    const path = issue.path.map(String).join(".") || "_";
    errors[path] ??= issue.message;
  }
  return errors;
}

/** Parses with a schema into a FormResult. */
export function parseWith<S extends z.ZodType>(schema: S, input: unknown): FormResult<z.output<S>> {
  const r = schema.safeParse(input);
  return r.success ? { ok: true, value: r.data } : fail(issuesToErrors(r.error));
}

// ---------------------------------------------------------------- pieces

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
/** Line ends as "\n" and no whitespace at either end. */
export const cleanText = (v: unknown) => str(v).replace(/\r\n?/g, "\n").trim();

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A URL part: lowercase letters, digits and single hyphens, 2–80 characters. */
export const slugField = z.preprocess(
  (v) => cleanText(v).toLowerCase(),
  z
    .string()
    .min(2, "Vähemalt 2 märki.")
    .max(80, "Kuni 80 märki.")
    .regex(SLUG_RE, "Ainult väikesed tähed a–z, numbrid ja sidekriipsud (nt minu-pakk)."),
);

/** A translatable text: { et, en, ru } with every language trimmed and empty ones left out. `required`: Estonian must be there. */
export function i18nField({ required = false, max = 2000 }: { required?: boolean; max?: number } = {}) {
  return z
    .preprocess(
      (v) => {
        const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
        return { et: cleanText(o.et), en: cleanText(o.en), ru: cleanText(o.ru) };
      },
      z.object({
        et: required ? z.string().min(1, "Eestikeelne tekst on kohustuslik.").max(max, `Kuni ${max} märki.`) : z.string().max(max, `Kuni ${max} märki.`),
        en: z.string().max(max, `Kuni ${max} märki.`),
        ru: z.string().max(max, `Kuni ${max} märki.`),
      }),
    )
    .transform((v): I18n => {
      const out: I18n = {};
      if (v.et) out.et = v.et;
      if (v.en) out.en = v.en;
      if (v.ru) out.ru = v.ru;
      return out;
    });
}

/** A checkbox: present ("on") is true, absent is false. */
export const checkField = z.preprocess((v) => v === "on" || v === "true" || v === "1" || v === true, z.boolean());

const intNumber = (min: number, max: number) =>
  z
    .number({ error: "Sisesta täisarv." })
    .int("Sisesta täisarv.")
    .min(min, `Vähemalt ${min}.`)
    .max(max, `Kuni ${max}.`);

/** A typed whole number; empty is `empty` (undefined: required). */
const toInt = (empty: null | undefined) => (v: unknown) => {
  const s = cleanText(v);
  if (s === "") return empty;
  return /^-?\d+$/.test(s) ? Number(s) : Number.NaN;
};

/** A whole number within bounds. */
export const intField = (min: number, max: number): z.ZodType<number> => z.preprocess(toInt(undefined), intNumber(min, max));

/** A whole number within bounds, or null when the field is empty. */
export const optionalIntField = (min: number, max: number): z.ZodType<number | null> =>
  z.preprocess(toInt(null), intNumber(min, max).nullable());

const eurosNumber = (positive: boolean) => {
  const n = z.number({ error: "Sisesta summa eurodes, nt 6,90." }).int();
  return positive ? n.min(1, "Summa peab olema suurem kui 0.") : n;
};

/** Typed euros ("6,90", "6.90", "6") as cents; empty is `empty`. */
const toCents = (empty: null | undefined) => (v: unknown) => {
  const s = cleanText(v);
  if (s === "") return empty;
  return parseEuros(s) ?? Number.NaN;
};

/** Euros as typed into cents (0 allowed unless `positive`). */
export const eurosField = ({ positive = false } = {}): z.ZodType<number> => z.preprocess(toCents(undefined), eurosNumber(positive));

/** Euros as typed into cents, or null when the field is empty. */
export const optionalEurosField = ({ positive = false } = {}): z.ZodType<number | null> =>
  z.preprocess(toCents(null), eurosNumber(positive).nullable());

/** A plain one-line text; empty is null. */
export const optionalText = (max: number) =>
  z.preprocess((v) => cleanText(v).replace(/\s*\n\s*/g, " "), z.string().max(max, `Kuni ${max} märki.`)).transform((v) => v || null);

/** A multi-line text; empty is null. */
export const optionalLongText = (max: number) => z.preprocess(cleanText, z.string().max(max, `Kuni ${max} märki.`)).transform((v) => v || null);

export const uuidField = z.uuid("Vigane viide.");

/** An id from a hidden field or a select; empty is null. */
export const optionalUuid = z.preprocess((v) => cleanText(v) || null, z.uuid("Vigane valik.").nullable());

/** "draft" | "published" | "archived". */
export const statusField = z.enum(["draft", "published", "archived"], { error: "Vali olek." });

// ---------------------------------------------------------------- Tallinn time

export const TZ = "Europe/Tallinn";

/** Minutes Tallinn is ahead of UTC at an instant (120 in winter, 180 in summer). */
function tzOffsetMinutes(at: number, timeZone = TZ): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (t: string) => Number(parts.find((p) => p.type === t)!.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(at / 1000) * 1000) / 60_000);
}

/** The instant of a Tallinn wall-clock time. */
export function tallinnTime(y: number, m: number, d: number, h = 0, min = 0, s = 0, ms = 0): Date {
  const guess = Date.UTC(y, m - 1, d, h, min, s, ms);
  let at = guess - tzOffsetMinutes(guess) * 60_000;
  at = guess - tzOffsetMinutes(at) * 60_000; // again at the result: right across a daylight-saving change
  return new Date(at);
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "2026-12-01" (a date input) as the start of that day in Tallinn, or its last millisecond with `endOfDay`. Null if not a date. */
export function parseTallinnDate(value: string, { endOfDay = false } = {}): Date | null {
  const m = DATE_RE.exec(value.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return endOfDay ? new Date(tallinnTime(y, mo, d + 1).getTime() - 1) : tallinnTime(y, mo, d);
}

/** The Tallinn date of an instant as "2026-12-01" (for a date input's value). */
export function tallinnDateString(at: Date | null | undefined): string {
  if (!at) return "";
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(at);
}

/** The start of the day in Tallinn that is `days` days after (or before) the day of `at`. */
export function tallinnDayStart(at: Date, days = 0): Date {
  const [y, m, d] = tallinnDateString(at).split("-").map(Number);
  return tallinnTime(y, m, d + days);
}

export const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "2026-11" of an instant in Tallinn. */
export const tallinnMonth = (at: Date) => tallinnDateString(at).slice(0, 7);

/** The instants a Tallinn month starts and ends (end exclusive). */
export function tallinnMonthRange(month: string): { start: Date; end: Date } {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error("not a month");
  const y = Number(m[1]);
  const mo = Number(m[2]);
  return { start: tallinnTime(y, mo, 1), end: tallinnTime(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1, 1) };
}

/** An optional date input as an instant (start of day, or end of day); empty is null. */
export const dateField = (endOfDay = false) =>
  z
    .preprocess((v) => cleanText(v), z.string())
    .transform((v, ctx) => {
      if (v === "") return null;
      const d = parseTallinnDate(v, { endOfDay });
      if (!d) {
        ctx.addIssue({ code: "custom", message: "Vigane kuupäev." });
        return z.NEVER;
      }
      return d;
    });

// ---------------------------------------------------------------- display

const DATE_TIME = new Intl.DateTimeFormat("et-EE", { timeZone: TZ, dateStyle: "short", timeStyle: "short" });
const DATE_ONLY = new Intl.DateTimeFormat("et-EE", { timeZone: TZ, dateStyle: "short" });

export const fmtDateTime = (d: Date | null | undefined) => (d ? DATE_TIME.format(d) : "–");
export const fmtDate = (d: Date | null | undefined) => (d ? DATE_ONLY.format(d) : "–");

/** Postgres "unique_violation", from postgres.js or PGlite, possibly wrapped by drizzle. */
export function isUniqueViolation(e: unknown): boolean {
  const code = (x: unknown) => (typeof x === "object" && x !== null ? (x as { code?: unknown }).code : undefined);
  return code(e) === "23505" || code((e as { cause?: unknown })?.cause) === "23505";
}
