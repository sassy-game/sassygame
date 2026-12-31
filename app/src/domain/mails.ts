import { and, count, eq, gte, inArray, isNotNull } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { mailLog, settings, users } from "@/db/schema";
import { isEmail } from "@/domain/email";
import { fail, i18nField, optionalText, parseWith, type FormResult } from "@/domain/admin/form";
import { pg } from "@/domain/admin/db";
import { LOCALES, type Locale } from "@/i18n/config";
import { pick, type I18n } from "@/i18n/field";

// The letters the shop sends by itself: what each one says (the owner changes the words in the admin, Kirjad) and the
// company's details at the foot of every letter. Only what she changed is stored, over the defaults here, so a text she
// never touched can still be improved in the code. How a letter looks is server/mails/layout.ts.

export const MAIL_KINDS = ["login", "order", "bundle", "gift", "giftBought", "present", "presentBought", "remind1", "remind2"] as const;
export type MailKind = (typeof MAIL_KINDS)[number];
export const isMailKind = (v: unknown): v is MailKind => typeof v === "string" && (MAIL_KINDS as readonly string[]).includes(v);

/** A letter that does not go out is tried this many times in all; after that only the owner can send it (`lostLetters`). */
export const MAIL_ATTEMPTS = 5;

export const TEXT_FIELDS = ["subject", "heading", "text", "button"] as const;
export type TextField = (typeof TEXT_FIELDS)[number];
export type MailTexts = Record<TextField, I18n>;

/** The words in curly brackets that the shop fills in when it sends the letter ("{kood}"), per letter. */
export const MAIL_WORDS: Record<MailKind, string[]> = {
  login: ["kood"],
  order: ["pakk"],
  bundle: ["komplekt"],
  gift: ["kinkija", "summa"],
  giftBought: ["saaja", "summa"],
  present: ["kinkija", "kingitus"],
  presentBought: ["pakk"],
  remind1: ["pakk", "hind"],
  remind2: ["pakk", "hind", "soodustus", "kuupäev"],
};

const t = (et: string, en: string, ru: string): I18n => ({ et, en, ru });

export const MAIL_DEFAULTS: Record<MailKind, MailTexts> = {
  login: {
    subject: t("Sinu kood: {kood}", "Your code: {kood}", "Ваш код: {kood}"),
    heading: t("Logi sisse", "Sign in", "Вход"),
    text: t("Sisesta see kood lehel, mis sul avatud on.", "Type this code on the page you have open.", "Введите этот код на открытой странице."),
    button: t("Logi sisse", "Sign in", "Войти"),
  },
  order: {
    subject: t("Sinu ost on kinnitatud", "Your purchase is confirmed", "Ваша покупка подтверждена"),
    heading: t("Pakk on sinu", "The pack is yours", "Набор ваш"),
    text: t("Leiad selle alati Minu mängude alt.", "You will always find it in My games.", "Он всегда ждёт вас в «Моих играх»."),
    button: t("Mängi kohe", "Play now", "Играть сейчас"),
  },
  bundle: {
    subject: t("Sinu ost on kinnitatud", "Your purchase is confirmed", "Ваша покупка подтверждена"),
    heading: t("{komplekt}", "{komplekt}", "{komplekt}"),
    text: t("Kõik kolm pakki on nüüd sinu.", "All three packs are yours now.", "Все три набора теперь ваши."),
    button: t("Ava Minu mängud", "Open My games", "Открыть «Мои игры»"),
  },
  gift: {
    subject: t("Sulle on kingitus", "There is a gift for you", "Вам подарок"),
    heading: t("Kingitus sulle", "A gift for you", "Подарок для вас"),
    text: t("{kinkija} kinkis sulle {summa} SASSYGAME'i mängude jaoks.", "{kinkija} gave you {summa} to spend on SASSYGAME games.", "{kinkija} дарит вам {summa} на игры SASSYGAME."),
    button: t("Vali mäng", "Choose a game", "Выбрать игру"),
  },
  giftBought: {
    subject: t("Sinu ost on kinnitatud", "Your purchase is confirmed", "Ваша покупка подтверждена"),
    heading: t("Kinkekaart on olemas", "Your gift card is ready", "Подарочная карта готова"),
    text: t("{summa} kinkekaardi saab {saaja}.", "The {summa} gift card goes to {saaja}.", "Карту на {summa} получит {saaja}."),
    button: t("Vaata mänge", "See the games", "Посмотреть игры"),
  },
  // a pack or the bundle for someone else. The subject never names a game: others may see it on a phone's screen
  present: {
    subject: t("Sulle on kingitus", "There is a gift for you", "Вам подарок"),
    heading: t("Kingitus sulle", "A gift for you", "Подарок для вас"),
    text: t("{kinkija} kinkis sulle {kingitus}.", "{kinkija} gave you {kingitus}.", "{kinkija} дарит вам {kingitus}."),
    button: t("Ava kingitus", "Open the gift", "Открыть подарок"),
  },
  presentBought: {
    subject: t("Sinu ost on kinnitatud", "Your purchase is confirmed", "Ваша покупка подтверждена"),
    heading: t("Kingitus on valmis", "The gift is ready", "Подарок готов"),
    text: t("Aitäh! Kingitus ootab nüüd avajat.", "Thank you! The gift is now waiting to be opened.", "Спасибо! Подарок ждёт, когда его откроют."),
    button: t("Vaata mänge", "See the games", "Посмотреть игры"),
  },
  // also about a bundle, so not a word of "the pack"
  remind1: {
    subject: t("Midagi jäi pooleli", "Something was left unfinished", "Кое-что осталось незавершённым"),
    heading: t("See ootab sind", "It is waiting for you", "Ваш выбор ждёт"),
    text: t("Tegid valiku, aga ost jäi pooleli. Jätka sealt, kus lõpetasid.", "You made your choice, but the purchase was not finished. Pick up where you left off.", "Вы сделали выбор, но покупка не завершена. Продолжите с того же места."),
    button: t("Lõpeta ost, {hind}", "Finish for {hind}", "Завершить за {hind}"),
  },
  remind2: {
    subject: t("Sinu valik, {soodustus} soodsam", "Your choice, {soodustus} off", "Ваш выбор на {soodustus} дешевле"),
    heading: t("{soodustus} soodsam", "{soodustus} off", "Скидка {soodustus}"),
    text: t("Lõpeta ost hiljemalt {kuupäev}.", "Finish by {kuupäev}.", "Завершите покупку до {kuupäev} включительно."),
    button: t("Lõpeta ost, {hind}", "Finish for {hind}", "Завершить за {hind}"),
  },
};

const MAX: Record<TextField, number> = { subject: 120, heading: 60, text: 1000, button: 40 };

export type Company = { name: string; regCode: string; email: string; /** Not filled in yet: the example below. */ sample: boolean };
/** Shown until the owner's company exists (sample data while the site is a test). */
export const COMPANY_SAMPLE: Company = { name: "Näidis OÜ (testpood)", regCode: "00000000", email: "", sample: true };

const TEXTS_KEY = "mail_texts";
const COMPANY_KEY = "company";

const i18nShape = z.object(Object.fromEntries(LOCALES.map((l) => [l, z.string().max(1000).optional()]))).partial();
const textsShape = z.object({ subject: i18nShape, heading: i18nShape, text: i18nShape, button: i18nShape }).partial();
const companyShape = z.object({ name: z.string().max(120), regCode: z.string().max(40), email: z.string().max(254) });

/** Stored words over the defaults, per language: a language left empty keeps its default. */
function withDefaults(kind: MailKind, stored: unknown): MailTexts {
  const parsed = textsShape.safeParse(stored);
  const own = parsed.success ? parsed.data : {};
  const out = {} as MailTexts;
  for (const f of TEXT_FIELDS) {
    const base = MAIL_DEFAULTS[kind][f];
    out[f] = Object.fromEntries(LOCALES.map((l) => [l, own[f]?.[l]?.trim() || base[l] || ""]));
  }
  return out;
}

export type MailSettings = { texts: Record<MailKind, MailTexts>; company: Company };

export function parseMailSettings(texts: unknown, company: unknown): MailSettings {
  const all = (texts && typeof texts === "object" ? texts : {}) as Record<string, unknown>;
  const c = companyShape.safeParse(company);
  return {
    texts: Object.fromEntries(MAIL_KINDS.map((k) => [k, withDefaults(k, all[k])])) as Record<MailKind, MailTexts>,
    company: !c.success ? COMPANY_SAMPLE : c.data.name ? { ...c.data, sample: false } : { ...COMPANY_SAMPLE, email: c.data.email },
  };
}

export async function loadMailSettings(db: Q): Promise<MailSettings> {
  const rows = await db.select({ key: settings.key, value: settings.value }).from(settings).where(inArray(settings.key, [TEXTS_KEY, COMPANY_KEY]));
  const of = (key: string) => rows.find((r) => r.key === key)?.value;
  return parseMailSettings(of(TEXTS_KEY), of(COMPANY_KEY));
}

async function saveSetting(db: Q, key: string, value: unknown, now = new Date()): Promise<void> {
  await pg(db).insert(settings).values({ key, value, updatedAt: now }).onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } });
}

/** Fills the words in curly brackets; an unknown one is left out of the letter. */
export const fillWords = (s: string, words: Readonly<Record<string, string>>) => s.replace(/\{([\p{L}]+)\}/gu, (_, k: string) => words[k] ?? "");

/** One letter's words in one language, filled. */
export function wordsOf(texts: MailTexts, locale: Locale, words: Readonly<Record<string, string>>): Record<TextField, string> {
  return Object.fromEntries(TEXT_FIELDS.map((f) => [f, fillWords(pick(texts[f], locale), words).trim()])) as Record<TextField, string>;
}

// ---------------------------------------------------------------- the admin (Kirjad)

const textsForm = z.object({
  subject: i18nField({ max: MAX.subject }),
  heading: i18nField({ max: MAX.heading }),
  text: i18nField({ max: MAX.text }),
  button: i18nField({ max: MAX.button }),
});

/** The letter's words as typed (an autosave or the live picture beside the form). */
export const parseMailTexts = (input: unknown): FormResult<MailTexts> => parseWith(textsForm, input);

/** A message for every field with a word in curly brackets that this letter does not know: it would be left out of it. */
function unknownWords(kind: MailKind, texts: MailTexts): Record<string, string> {
  const errors: Record<string, string> = {};
  const known = MAIL_WORDS[kind].map((w) => `{${w}}`).join(", ");
  for (const f of TEXT_FIELDS)
    for (const l of LOCALES) {
      const odd = [...(texts[f][l] ?? "").matchAll(/\{([^{}]*)\}/g)].find((m) => !MAIL_WORDS[kind].includes(m[1]));
      if (odd) errors[`${f}.${l}`] = `Pood ei tea, mis on ${odd[0]}. Selles kirjas saab kasutada ainult: ${known}.`;
    }
  return errors;
}

/** What is typed, with the defaults where a field is empty: what the letter would say. */
export const textsForLetter = (kind: MailKind, typed: Partial<MailTexts>): MailTexts => withDefaults(kind, typed);

/** Keeps only what differs from the default: emptying a field, or typing the default again, brings the default back. */
export async function saveMailTexts(db: Q, kind: MailKind, input: unknown): Promise<FormResult> {
  const r = parseMailTexts(input);
  if (!r.ok) return r;
  const odd = unknownWords(kind, r.value);
  if (Object.keys(odd).length) return fail(odd);
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, TEXTS_KEY)).limit(1);
  const all = { ...((row?.value ?? {}) as Record<string, unknown>) };
  const own: Partial<MailTexts> = {};
  for (const f of TEXT_FIELDS) {
    const changed = Object.fromEntries(LOCALES.filter((l) => r.value[f][l] && r.value[f][l] !== MAIL_DEFAULTS[kind][f][l]).map((l) => [l, r.value[f][l]]));
    if (Object.keys(changed).length) own[f] = changed;
  }
  if (Object.keys(own).length) all[kind] = own;
  else delete all[kind];
  await saveSetting(db, TEXTS_KEY, all);
  return { ok: true, value: undefined };
}

const companyForm = z.object({ name: optionalText(120), regCode: optionalText(40), email: optionalText(254) });

export async function saveCompany(db: Q, input: unknown): Promise<FormResult> {
  const r = parseWith(companyForm, input);
  if (!r.ok) return r;
  const { name, regCode, email } = r.value;
  if (email && !isEmail(email)) return fail({ email: "See ei ole e-posti aadress." });
  await saveSetting(db, COMPANY_KEY, { name: name ?? "", regCode: regCode ?? "", email: email ?? "" });
  return { ok: true, value: undefined };
}

/** How many letters of each kind went out in the last 30 days. */
export async function sentCounts(db: Q, now = new Date()): Promise<Map<string, number>> {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const rows = await db
    .select({ kind: mailLog.kind, n: count() })
    .from(mailLog)
    .where(and(eq(mailLog.status, "sent"), gte(mailLog.sentAt, since)))
    .groupBy(mailLog.kind);
  return new Map(rows.map((r) => [r.kind, Number(r.n)]));
}

/** How many people asked for offers, per language they use. */
export async function offerReaders(db: Q): Promise<{ total: number; by: Record<Locale, number> }> {
  const rows = await db.select({ locale: users.locale, n: count() }).from(users).where(isNotNull(users.offersConsentAt)).groupBy(users.locale);
  const by = Object.fromEntries(LOCALES.map((l) => [l, rows.filter((r) => r.locale === l).reduce((sum, r) => sum + Number(r.n), 0)])) as Record<Locale, number>;
  return { total: rows.reduce((sum, r) => sum + Number(r.n), 0), by };
}
