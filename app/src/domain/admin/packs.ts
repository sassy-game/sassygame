import { and, asc, eq, isNull, lt, ne, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { cards, entitlements, orderPacks, orders, packs, scenarios } from "@/db/schema";
import { CARD_TYPES_OF_KIND, OFFERED_KINDS, PACK_KINDS, WORLD_OF_KIND, WORLDS, type PackKind } from "@/domain/game-kinds";
import { isMediaKey } from "@/server/media-url";
import {
  checkField,
  eurosField,
  fail,
  type FormResult,
  i18nField,
  intField,
  isUniqueViolation,
  parseWith,
  slugField,
  statusField,
} from "./form";
import { pg } from "./db";
import { moveInOrder, moveOnto } from "./order";

// The packs of the admin: the list with its filters and order, and creating and saving a pack.

export type Pack = typeof packs.$inferSelect;

/** An optional image key from the cover field: one putMedia made, or empty. */
export const coverField = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().refine((v) => v === "" || isMediaKey(v), "Vigane pilt, laadi see uuesti üles."),
).transform((v) => v || null);

/** Slugs that a route already uses next to /checkout/[slug]. */
export const RESERVED_PACK_SLUGS: ReadonlySet<string> = new Set(["return", "mock", "bundle"]);

const packFields = z.object({
    // /checkout/return, /checkout/mock/… and /checkout/bundle are pages of their own: a pack with such a slug could never be bought.
    slug: slugField.refine((s) => !RESERVED_PACK_SLUGS.has(s), "Seda aadressi kasutab sait ise. Vali teine."),
    kind: z.enum(OFFERED_KINDS, { error: "Vali paki tüüp." }),
    title: i18nField({ required: true, max: 120 }),
    tagline: i18nField({ max: 200 }),
    description: i18nField({ max: 4000 }),
    usage: i18nField({ max: 120 }),
    intensity: intField(1, 5),
    price: eurosField(),
    previewCount: intField(0, 100),
    featured: checkField,
    status: statusField,
    coverKey: coverField,
  });

const settingsOut = <T extends { kind: PackKind; price: number }>({ price, ...v }: T) => ({
  ...v,
  world: WORLD_OF_KIND[v.kind],
  priceCents: price,
});

export const packSchema = packFields.transform(settingsOut);

export type PackInput = z.output<typeof packSchema>;

export function parsePack(input: unknown): FormResult<PackInput> {
  return parseWith(packSchema, input);
}

/** Is the slug used by another row of `table` (packs: unique; ignores `exceptId`)? */
export async function packSlugTaken(db: Q, slug: string, exceptId?: string | null): Promise<boolean> {
  const where = exceptId ? and(eq(packs.slug, slug), ne(packs.id, exceptId)) : eq(packs.slug, slug);
  const [row] = await db.select({ id: packs.id }).from(packs).where(where).limit(1);
  return !!row;
}

const SLUG_TAKEN = { slug: "See aadress on juba kasutusel. Vali teine." };

/** Creates a pack at the end of the order. */
export async function createPack(db: Q, input: PackInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  if (await packSlugTaken(db, input.slug)) return fail(SLUG_TAKEN);
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${packs.position}), -1)::int` }).from(packs);
  try {
    const [row] = await pg(db)
      .insert(packs)
      .values({ ...input, position: max + 1, publishedAt: input.status === "published" ? now : null, createdAt: now, updatedAt: now })
      .returning({ id: packs.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

/** Can a pack with these cards and scenarios become `kind`? Its cards must all be types the new kind holds. */
async function kindChangeProblem(db: Q, packId: string, kind: PackKind): Promise<string | null> {
  const allowed = CARD_TYPES_OF_KIND[kind];
  const types = await db.selectDistinct({ type: cards.type }).from(cards).where(eq(cards.packId, packId));
  if (types.some((t) => !allowed.includes(t.type))) return "Tüüpi ei saa muuta: pakil on kaarte, mis uude tüüpi ei sobi. Kustuta või muuda need enne.";
  if (kind !== "scenarios") {
    const [s] = await db.select({ id: scenarios.id }).from(scenarios).where(eq(scenarios.packId, packId)).limit(1);
    if (s) return "Tüüpi ei saa muuta: pakil on stsenaariume.";
  }
  return null;
}

/** Saves a pack. The first publish sets publishedAt; later ones keep it. */
export async function updatePack(db: Q, id: string, input: PackInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  const [current] = await db.select().from(packs).where(eq(packs.id, id)).limit(1);
  if (!current) return fail({ _: "Pakki ei leitud." });
  if (await packSlugTaken(db, input.slug, id)) return fail(SLUG_TAKEN);
  if (input.kind !== current.kind) {
    const problem = await kindChangeProblem(db, id, input.kind);
    if (problem) return fail({ kind: problem });
  }
  const publishedAt = current.publishedAt ?? (input.status === "published" ? now : null);
  try {
    await db
      .update(packs)
      .set({ ...input, publishedAt, updatedAt: now })
      .where(eq(packs.id, id));
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
  return { ok: true, value: { id } };
}

export async function getPack(db: Q, id: string): Promise<Pack | null> {
  const [row] = await db.select().from(packs).where(eq(packs.id, id)).limit(1);
  return row ?? null;
}

export type PackFilter = { world?: (typeof WORLDS)[number]; kind?: PackKind; status?: Pack["status"] };

export const packFilterSchema = z.object({
  world: z.enum(WORLDS).optional().catch(undefined),
  kind: z.enum(PACK_KINDS).optional().catch(undefined),
  status: statusField.optional().catch(undefined),
});

function filterWhere(f: PackFilter): SQL | undefined {
  const parts = [f.world && eq(packs.world, f.world), f.kind && eq(packs.kind, f.kind), f.status && eq(packs.status, f.status)].filter(
    (x): x is SQL => !!x,
  );
  return parts.length ? and(...parts) : undefined;
}

const ORDER = [asc(packs.position), asc(packs.createdAt), asc(packs.id)] as const;

/** The packs in their order, with how many cards and scenarios each has and whether anybody bought or has it (`packInUse`). */
export async function listPacks(db: Q, filter: PackFilter = {}) {
  return db
    .select({
      pack: packs,
      // (written out: drizzle leaves the table name off columns in a one-table select, see codes.ts)
      cardCount: sql<number>`(select count(*)::int from "cards" c where c."pack_id" = "packs"."id")`,
      scenarioCount: sql<number>`(select count(*)::int from "scenarios" s where s."pack_id" = "packs"."id")`,
      inUse: sql<boolean>`(exists (select 1 from "orders" o where o."pack_id" = "packs"."id") or exists (select 1 from "order_packs" b where b."pack_id" = "packs"."id") or exists (select 1 from "entitlements" e where e."pack_id" = "packs"."id"))`,
    })
    .from(packs)
    .where(filterWhere(filter))
    .orderBy(...ORDER);
}

/** All packs for selects (id, slug, title), in order. */
export async function packOptions(db: Q) {
  return db.select({ id: packs.id, slug: packs.slug, title: packs.title, status: packs.status, kind: packs.kind }).from(packs).orderBy(...ORDER);
}

/**
 * Moves a pack one place up or down. With a filter it trades places with its neighbour among the packs the filter shows
 * (the list the admin sees); every pack is then numbered 0, 1, 2… in the new order.
 */
export async function movePack(db: Q, id: string, dir: "up" | "down", filter: PackFilter = {}): Promise<void> {
  await db.transaction(async (tx) => {
    const all = await tx.select({ id: packs.id }).from(packs).orderBy(...ORDER).for("update");
    const shown = new Set((await tx.select({ id: packs.id }).from(packs).where(filterWhere(filter))).map((r) => r.id));
    const order = moveInOrder(
      all.map((r) => r.id),
      id,
      dir,
      shown,
    );
    if (!order) return;
    for (const [position, packId] of order.entries()) await tx.update(packs).set({ position }).where(eq(packs.id, packId));
  });
}

/** Drag and drop in the packs list: `id` takes the place of `target` in the store order; every pack is numbered again. */
export async function movePackOnto(db: Q, id: string, target: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    const all = await tx.select({ id: packs.id }).from(packs).orderBy(...ORDER).for("update");
    const order = moveOnto(
      all.map((r) => r.id),
      id,
      target,
    );
    if (!order) return false;
    for (const [position, packId] of order.entries()) await tx.update(packs).set({ position }).where(eq(packs.id, packId));
    return true;
  });
}

/** "Esile" in the packs list. */
export async function setPackFeatured(db: Q, id: string, featured: boolean): Promise<boolean> {
  const rows = await pg(db).update(packs).set({ featured, updatedAt: new Date() }).where(eq(packs.id, id)).returning({ id: packs.id });
  return rows.length > 0;
}

/** Has any order (of the pack alone or of a bundle with it) pointed at this pack, or has anybody it on their account (free, or given by hand)? */
export async function packInUse(db: Q, id: string): Promise<boolean> {
  const [[single], [bundled], [held]] = await Promise.all([
    db.select({ id: orders.id }).from(orders).where(eq(orders.packId, id)).limit(1),
    db.select({ id: orderPacks.orderId }).from(orderPacks).where(eq(orderPacks.packId, id)).limit(1),
    db.select({ id: entitlements.packId }).from(entitlements).where(eq(entitlements.packId, id)).limit(1),
  ]);
  return !!(single || bundled || held);
}

/** A pack may be deleted only while no order points at it (the books keep orders) and nobody has it. Cards and scenarios go with it. */
export async function deletePack(db: Q, id: string): Promise<FormResult> {
  if (await packInUse(db, id)) return fail({ _: "Pakk on kellegi kontol või tellimuses, seda ei saa kustutada. Peida see poest." });
  await db.delete(packs).where(eq(packs.id, id));
  return { ok: true, value: undefined };
}

// ---------------------------------------------------------------- the pack editor (docs/design/admin.md 2.3, 6.3)

/** The editor saves a pack in three parts, each its own form: the texts, the settings (inspector), the address. */
export const PACK_PARTS = ["texts", "settings", "address"] as const;
export type PackPart = (typeof PACK_PARTS)[number];

const partSchemas = {
  texts: packFields.pick({ title: true, tagline: true, description: true, usage: true }),
  settings: packFields.pick({ kind: true, intensity: true, price: true, previewCount: true, featured: true, coverKey: true }).transform(settingsOut),
  address: packFields.pick({ slug: true }),
} as const;

/** "Õhtu ääres" → "ohtu-aares": an address from an Estonian title ("" when nothing is left). */
export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[õö]/g, "o")
    .replace(/ä/g, "a")
    .replace(/ü/g, "u")
    .replace(/š/g, "s")
    .replace(/ž/g, "z")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/, "");
}

const DRAFT_PREFIX = "uus-pakk-";

/** Does the address still follow the title (a new draft's placeholder, or made from the title as it was)? */
export function followsTitle(slug: string, titleEt: string | undefined, placeholder = DRAFT_PREFIX) {
  if (slug.startsWith(placeholder)) return true;
  const base = slugFromTitle(titleEt ?? "");
  // the title's address, or it with "-2", "-3"… when another record had it first (a slug is only a-z, 0-9 and "-")
  return !!base && (slug === base || (slug.startsWith(`${base}-`) && /^\d+$/.test(slug.slice(base.length + 1))));
}

/** `base`, or `base-2`, `base-3`… whichever no other pack has. */
async function freeSlug(db: Q, base: string, exceptId: string): Promise<string | null> {
  for (let n = 1; n <= 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!RESERVED_PACK_SLUGS.has(slug) && !(await packSlugTaken(db, slug, exceptId))) return slug;
  }
  return null;
}

/** Makes an empty draft of `kind` (last in the order) and gives its id: "+ Uus pakk" opens it at once. */
export async function createDraftPack(db: Q, kind: PackKind, now = new Date()): Promise<{ id: string }> {
  const [{ max }] = await db.select({ max: sql<number>`coalesce(max(${packs.position}), -1)::int` }).from(packs);
  for (;;) {
    const slug = `${DRAFT_PREFIX}${Math.random().toString(36).slice(2, 8)}`;
    try {
      const [row] = await pg(db)
        .insert(packs)
        .values({ slug, kind, world: WORLD_OF_KIND[kind], status: "draft", position: max + 1, createdAt: now, updatedAt: now })
        .returning({ id: packs.id });
      return row;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
}

/**
 * Saves one part of a pack. The texts of a pack never published also move its address along with the Estonian title,
 * until the address is edited by hand. Answers the address the pack has now.
 */
export async function updatePackPart(db: Q, id: string, part: PackPart, input: unknown, now = new Date()): Promise<FormResult<{ slug: string }>> {
  const [current] = await db.select().from(packs).where(eq(packs.id, id)).limit(1);
  if (!current) return fail({ _: "Pakki ei leitud." });
  const parsed = parseWith(partSchemas[part] as z.ZodType<Record<string, unknown>>, input);
  if (!parsed.ok) return parsed;
  const set: Record<string, unknown> = { ...parsed.value, updatedAt: now };

  if (part === "address") {
    if (await packSlugTaken(db, set.slug as string, id)) return fail(SLUG_TAKEN);
  } else if (part === "settings" && set.kind !== current.kind) {
    const problem = await kindChangeProblem(db, id, set.kind as PackKind);
    if (problem) return fail({ kind: problem });
  } else if (part === "texts" && !current.publishedAt && followsTitle(current.slug, current.title.et)) {
    const base = slugFromTitle((set.title as { et?: string }).et ?? "");
    const slug = base.length >= 2 && base !== slugFromTitle(current.title.et ?? "") ? await freeSlug(db, base, id) : null;
    if (slug) set.slug = slug;
  }
  try {
    const [row] = await pg(db).update(packs).set(set).where(eq(packs.id, id)).returning({ slug: packs.slug });
    return { ok: true, value: row };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

/** Empty drafts do not pile up: a never-published draft with no title, cover, cards, scenarios or orders, made over an hour ago. */
export async function deleteEmptyDraftPacks(db: Q, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 60 * 60 * 1000);
  const gone = await pg(db)
    .delete(packs)
    .where(
      and(
        eq(packs.status, "draft"),
        isNull(packs.publishedAt),
        isNull(packs.coverKey),
        lt(packs.createdAt, cutoff),
        sql`coalesce(${packs.title}->>'et', '') = ''`,
        sql`not exists (select 1 from ${cards} where ${cards.packId} = ${packs.id})`,
        sql`not exists (select 1 from ${scenarios} where ${scenarios.packId} = ${packs.id})`,
        sql`not exists (select 1 from ${orders} where ${orders.packId} = ${packs.id})`,
        sql`not exists (select 1 from ${orderPacks} where ${orderPacks.packId} = ${packs.id})`,
      ),
    )
    .returning({ id: packs.id });
  return gone.length;
}
