import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { settings } from "@/db/schema";
import { LOCALES } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import { logFailure } from "@/server/log";
import { pg } from "./admin/db";
import { i18nField, optionalUuid, parseWith, type FormResult } from "./admin/form";
import type { Pack } from "./packs";

// Home's "Kellele mäng sobib?" (Maria, 23.12, option B): four kinds of couples, each a big name that opens to a photo, a
// line or two and a pack to start with. The owner edits the title, the names, the texts and the packs in the admin (Lehed,
// "Kellele mäng sobib?"); the photos are places in Pildid ("who-<key>"). Stored as one settings row ("who-for").

/** In the order Home shows them; the first one is open. One night comes second, not first (Maria, 25.12). */
export const WHO_KEYS = ["date", "night", "young", "long"] as const;
export type WhoKey = (typeof WHO_KEYS)[number];

/** `packId`: the pack to start with; null: no link; undefined: not chosen yet, the demo pack in WHO_START then. */
export type WhoItem = { name: I18n; text: I18n; packId?: string | null };
export type WhoFor = { title: I18n } & Record<WhoKey, WhoItem>;

const SETTINGS_KEY = "who-for";

export const WHO_DEFAULTS: WhoFor = {
  title: { et: "Kellele mäng sobib?", en: "Who is it for?", ru: "Для кого эта игра?" },
  night: {
    name: { et: "Üheöösuhe", en: "One night", ru: "Одна ночь" },
    text: {
      et: "Teil on ainult täna õhtu. Kaardid murravad jää ja aitavad välja öelda, mis meeldib.",
      en: "Tonight is all you have. The cards break the ice and help you say what you like.",
      ru: "У вас есть только этот вечер. Карты растопят лёд и помогут сказать, что вам нравится.",
    },
  },
  date: {
    name: { et: "Kohting", en: "A date", ru: "Свидание" },
    text: {
      et: "Esimene või kümnes. Jutt ei jää toppama ja pinge kasvab kaart kaardi haaval.",
      en: "The first or the tenth. The talk never stalls and the tension grows card by card.",
      ru: "Первое или десятое. Разговор не прервётся, а напряжение растёт с каждой картой.",
    },
  },
  young: {
    name: { et: "Noor paar", en: "New couple", ru: "Новая пара" },
    text: {
      et: "Kõik on veel uus. Avastage koos, mis teile mõlemale meeldib.",
      en: "Everything is still new. Find out together what you both like.",
      ru: "Всё ещё в новинку. Узнайте вместе, что нравится вам обоим.",
    },
  },
  long: {
    name: { et: "Kaua koos", en: "Long together", ru: "Давно вместе" },
    text: {
      et: "Arvad, et tead temast kõike? Avasta oma inimene uuesti.",
      en: "Think you know everything about each other? Discover your person again.",
      ru: "Думаете, что знаете друг о друге всё? Откройте своего человека заново.",
    },
  },
};

/** The pack each one starts with until the owner chooses (by address); one that is not in the store gives no link. */
const WHO_START: Record<WhoKey, string> = {
  night: "first-spark",
  date: "date-night-choices",
  young: "dare-a-little",
  long: "how-well-do-you-know-me",
};

const i18nShape = z.object(Object.fromEntries(LOCALES.map((l) => [l, z.string().max(400).optional()]))).partial();
const itemShape = (d: WhoItem) =>
  z
    .object({ name: i18nShape.catch(d.name), text: i18nShape.catch(d.text), packId: z.uuid().nullable().optional().catch(undefined) })
    .catch(d);

/** What is stored, over the defaults; a broken value falls back to its default. */
export function parseWhoFor(value: unknown): WhoFor {
  const v = (value && typeof value === "object" ? value : {}) as Record<string, unknown>;
  const d = WHO_DEFAULTS;
  const item = (k: WhoKey) => itemShape(d[k]).parse(v[k] ?? d[k]) as WhoItem;
  return {
    title: i18nShape.catch(d.title).parse(v.title ?? d.title) as I18n,
    night: item("night"),
    date: item("date"),
    young: item("young"),
    long: item("long"),
  };
}

export async function loadWhoFor(db: Q): Promise<WhoFor> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, SETTINGS_KEY)).limit(1);
  return parseWhoFor(row?.value);
}

/** The same for Home, which must show even when the database fails: the defaults then (logged). */
export async function whoForOrDefault(db: Q): Promise<WhoFor> {
  try {
    return await loadWhoFor(db);
  } catch (e) {
    logFailure("[who-for] loading failed", e);
    return WHO_DEFAULTS;
  }
}

/** The pack one of them starts with, from the packs in the store; null: no link. */
export function startPack<P extends Pick<Pack, "id" | "slug">>(conf: WhoFor, key: WhoKey, published: readonly P[]): P | null {
  const { packId } = conf[key];
  if (packId === null) return null;
  return published.find((p) => (packId ? p.id === packId : p.slug === WHO_START[key])) ?? null;
}

const itemForm = z.object({
  name: i18nField({ required: true, max: 24 }),
  text: i18nField({ required: true, max: 200 }),
  packId: optionalUuid,
});
const form = z.object({ title: i18nField({ required: true, max: 60 }), night: itemForm, date: itemForm, young: itemForm, long: itemForm });

export async function saveWhoFor(db: Q, input: Record<string, unknown>, now = new Date()): Promise<FormResult> {
  const r = parseWith(form, input);
  if (!r.ok) return r;
  await pg(db)
    .insert(settings)
    .values({ key: SETTINGS_KEY, value: r.value, updatedAt: now })
    .onConflictDoUpdate({ target: settings.key, set: { value: r.value, updatedAt: now } });
  return { ok: true, value: undefined };
}
