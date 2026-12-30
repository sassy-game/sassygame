import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { settings } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { LOCALES } from "@/i18n/config";
import { pg } from "./admin/db";
import { checkField, eurosField, i18nField, parseWith, type FormResult } from "./admin/form";
import { WORLD_OF_KIND, WORLDS, type World } from "./game-kinds";
import { listPublishedPacks, ownedPackIds, type Pack } from "./packs";

// The bundle "Kolm maailma" (Maria, 21.12): the buyer picks one paid pack from each world and pays one price for the three.
// The owner sets it in the admin (Pakid, Kolm maailma): on or off, the price, its title, slogan and text, and packs left
// out of it.
// Stored as one settings row ("bundle"). Free packs are never in it (they are free anyway), nor packs the buyer already has.
// If the three picked packs cost less together than the bundle price, the buyer pays that lower sum. No discount codes
// (Dim, 21.12): a bundle is already the cheaper way.

export const BUNDLE_KEY = "bundle";

export type BundleSettings = {
  enabled: boolean;
  priceCents: number;
  title: I18n;
  /** The big line on the store's red offer card (Maria, 21.12); where it is empty the title stands there. */
  slogan: I18n;
  text: I18n;
  /** Paid packs the owner left out of the choice. */
  excluded: string[];
};

export const BUNDLE_DEFAULTS: BundleSettings = {
  enabled: true,
  priceCents: 1990,
  title: { et: "Kolm maailma", en: "Three worlds", ru: "Три мира" },
  slogan: { et: "Õhtu kolmes vaatuses", en: "An evening in three acts", ru: "Вечер в трёх актах" },
  text: {
    et: "Vali igast maailmast üks pakk: küsimused, väljakutsed ja üks stsenaarium.",
    en: "Pick one pack from each world: questions, challenges and one scenario.",
    ru: "Выберите по одному набору из каждого мира: вопросы, вызовы и один сценарий.",
  },
  excluded: [],
};

const i18nShape = z.object(Object.fromEntries(LOCALES.map((l) => [l, z.string().max(400).optional()]))).partial();
const stored = z.object({
  enabled: z.boolean().catch(BUNDLE_DEFAULTS.enabled),
  priceCents: z.number().int().min(1).max(1_000_000).catch(BUNDLE_DEFAULTS.priceCents),
  title: i18nShape.catch(BUNDLE_DEFAULTS.title),
  slogan: i18nShape.catch(BUNDLE_DEFAULTS.slogan),
  text: i18nShape.catch(BUNDLE_DEFAULTS.text),
  excluded: z.array(z.string().uuid()).max(500).catch([]),
});

/** What is stored, over the defaults; a broken value falls back to its default. */
export function parseBundleSettings(value: unknown): BundleSettings {
  const v = value && typeof value === "object" ? value : {};
  return stored.parse({ ...BUNDLE_DEFAULTS, ...v }) as BundleSettings;
}

export async function loadBundleSettings(db: Q): Promise<BundleSettings> {
  const [row] = await db.select({ value: settings.value }).from(settings).where(eq(settings.key, BUNDLE_KEY)).limit(1);
  return parseBundleSettings(row?.value);
}

export async function saveBundleSettings(db: Q, value: BundleSettings, now = new Date()): Promise<void> {
  await pg(db)
    .insert(settings)
    .values({ key: BUNDLE_KEY, value, updatedAt: now })
    .onConflictDoUpdate({ target: settings.key, set: { value, updatedAt: now } });
}

export type BundleOption = { pack: Pack; owned: boolean };
export type BundleWorld = { world: World; options: BundleOption[] };
export type BundleOffer = {
  settings: BundleSettings;
  worlds: BundleWorld[];
  /** On, and every world has a pack this person can still pick. */
  available: boolean;
};

/** The packs that can go in the bundle, per world in store order; `owned` marks those this person already has. */
export async function bundleOffer(db: Q, userId: string | null | undefined, given?: BundleSettings): Promise<BundleOffer> {
  const [conf, published, owned] = await Promise.all([given ?? loadBundleSettings(db), listPublishedPacks(db), ownedPackIds(db, userId)]);
  const out = new Set(conf.excluded);
  const worlds = WORLDS.map((world) => ({
    world,
    options: published
      .filter((p) => WORLD_OF_KIND[p.kind] === world && p.priceCents > 0 && !out.has(p.id))
      .map((pack) => ({ pack, owned: owned.has(pack.id) })),
  }));
  const available = conf.enabled && worlds.every((w) => w.options.some((o) => !o.owned));
  return { settings: conf, worlds, available };
}

/** The bundle's offer in the store. `giftOnly`: this person has every pack of a world, so they can only give the three. */
export type StoreOffer = { offer: BundleOffer; giftOnly: boolean };

/** What the store's front offers this person, or null when nobody can take the bundle (off, or a world without paid packs). */
export async function storeOffer(db: Q, userId: string | null | undefined): Promise<StoreOffer | null> {
  const offer = await bundleOffer(db, userId);
  if (offer.available) return { offer, giftOnly: false };
  const gift = userId && offer.settings.enabled ? await bundleOffer(db, null, offer.settings) : null;
  return gift?.available ? { offer: gift, giftOnly: true } : null;
}

/** Can this pack be picked in the bundle by this person (its page shows the bundle line then)? */
export const pickable = (offer: BundleOffer, packId: string) =>
  offer.available && offer.worlds.some((w) => w.options.some((o) => o.pack.id === packId && !o.owned));

/** The picked packs, one per world in world order, or null when the picks are not exactly that. */
export function resolvePicks(offer: BundleOffer, slugs: readonly string[]): Pack[] | null {
  if (!offer.available) return null;
  const wanted = new Set(slugs);
  const picked = offer.worlds.map((w) => w.options.filter((o) => !o.owned && wanted.has(o.pack.slug)));
  if (picked.some((p) => p.length !== 1) || wanted.size !== offer.worlds.length) return null;
  return picked.map((p) => p[0].pack);
}

/** Each world's pick when only one pack can be picked there (it is picked already in the picker). */
export function onlyChoices(offer: BundleOffer): Partial<Record<World, string>> {
  const out: Partial<Record<World, string>> = {};
  for (const w of offer.worlds) {
    const open = w.options.filter((o) => !o.owned);
    if (open.length === 1) out[w.world] = open[0].pack.slug;
  }
  return out;
}

export type BundleTotals = { separateCents: number; priceCents: number; savedCents: number };

/** What the picked packs cost separately and what the bundle costs: never more than separately. */
export function bundleTotals(priceCents: number, picked: readonly Pick<Pack, "priceCents">[]): BundleTotals {
  const separateCents = picked.reduce((s, p) => s + p.priceCents, 0);
  const price = Math.min(priceCents, separateCents);
  return { separateCents, priceCents: price, savedCents: separateCents - price };
}

/** The cheapest and the dearest three the choice allows today (the admin's hint). */
export function separateRange(offer: BundleOffer): { min: number; max: number } | null {
  const prices = offer.worlds.map((w) => w.options.map((o) => o.pack.priceCents));
  if (prices.some((p) => p.length === 0)) return null;
  return { min: prices.reduce((s, p) => s + Math.min(...p), 0), max: prices.reduce((s, p) => s + Math.max(...p), 0) };
}

// ---------------------------------------------------------------- the admin (Pakid, Kolm maailma)

const settingsForm = z.object({
  enabled: checkField,
  priceCents: eurosField({ positive: true }),
  title: i18nField({ required: true, max: 80 }),
  slogan: i18nField({ max: 60 }),
  text: i18nField({ max: 300 }),
});
const packsForm = z.object({ included: z.array(z.string().uuid()).max(500).catch([]) });

/**
 * Saves one of the admin's two forms: "settings" (on or off, the price, the title, slogan and text) or "packs" (which paid packs
 * can be picked: the ones not ticked are left out; a pack published later is in it until the owner unticks it).
 */
export async function saveBundleForm(db: Q, part: "settings" | "packs", input: Record<string, unknown>): Promise<FormResult> {
  const current = await loadBundleSettings(db);
  if (part === "settings") {
    const r = parseWith(settingsForm, input);
    if (!r.ok) return r;
    await saveBundleSettings(db, { ...current, ...r.value });
  } else {
    const r = parseWith(packsForm, { included: input.included ?? [] });
    if (!r.ok) return r;
    const on = new Set(r.value.included);
    const paid = (await listPublishedPacks(db)).filter((p) => p.priceCents > 0);
    // a pack that is not for sale now keeps its place in the list as it was
    const shown = new Set(paid.map((p) => p.id));
    const excluded = [...current.excluded.filter((id) => !shown.has(id)), ...paid.filter((p) => !on.has(p.id)).map((p) => p.id)];
    await saveBundleSettings(db, { ...current, excluded });
  }
  return { ok: true, value: undefined };
}
