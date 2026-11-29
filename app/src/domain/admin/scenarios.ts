import { and, asc, eq, lt, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { packs, scenarios } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { cleanText, fail, type FormResult, i18nField, isUniqueViolation, optionalIntField, parseWith, slugField } from "./form";
import { pg } from "./db";
import { moveInOrder } from "./order";
import { coverField, followsTitle, slugFromTitle } from "./packs";

// The guided scenarios of a GAME ROOM pack (kind "scenarios").

export type Scenario = typeof scenarios.$inferSelect;

export const TIMER_MAX_MINUTES = 600;

/** A scenario's timer: both empty (no timer), or 1 ≤ min ≤ max. The message is for the field it belongs to. */
export function timerProblem(min: number | null, max: number | null): { field: "timerMin" | "timerMax"; message: string } | null {
  if (min === null && max === null) return null;
  if (min === null) return { field: "timerMin", message: "Anna ka miinimum või jäta mõlemad tühjaks." };
  if (max === null) return { field: "timerMax", message: "Anna ka maksimum või jäta mõlemad tühjaks." };
  if (min < 1) return { field: "timerMin", message: "Vähemalt 1 minut." };
  if (max < min) return { field: "timerMax", message: "Maksimum ei saa olla väiksem kui miinimum." };
  if (max > TIMER_MAX_MINUTES) return { field: "timerMax", message: `Kuni ${TIMER_MAX_MINUTES} minutit.` };
  return null;
}

/** The step editor sends steps.et[], steps.en[], steps.ru[] in step order: zipped into I18n[], fully empty steps dropped. */
function zipSteps(v: unknown): Array<{ et: string; en: string; ru: string }> {
  const o = (typeof v === "object" && v !== null ? v : {}) as Record<string, unknown>;
  const list = (x: unknown) => (Array.isArray(x) ? x.map(cleanText) : typeof x === "string" ? [cleanText(x)] : []);
  const et = list(o.et);
  const en = list(o.en);
  const ru = list(o.ru);
  const n = Math.max(et.length, en.length, ru.length);
  return Array.from({ length: n }, (_, i) => ({ et: et[i] ?? "", en: en[i] ?? "", ru: ru[i] ?? "" })).filter((s) => s.et || s.en || s.ru);
}

const STEP_MAX = 2000;

const scenarioFields = z.object({
  slug: slugField,
  title: i18nField({ required: true, max: 120 }),
  tagline: i18nField({ max: 200 }),
  intro: i18nField({ max: 4000 }),
  setup: i18nField({ max: 2000 }),
  rules: i18nField({ max: 4000 }),
  steps: z.preprocess(
    zipSteps,
    z
      .array(
        z.object({
          et: z.string().min(1, "Eestikeelne tekst on kohustuslik.").max(STEP_MAX, `Kuni ${STEP_MAX} märki.`),
          en: z.string().max(STEP_MAX, `Kuni ${STEP_MAX} märki.`),
          ru: z.string().max(STEP_MAX, `Kuni ${STEP_MAX} märki.`),
        }),
      )
      .max(50, "Kuni 50 sammu."),
  ),
  timerMin: optionalIntField(0, 10_000),
  timerMax: optionalIntField(0, 10_000),
  coverKey: coverField,
});

type Timer = { timerMin: number | null; timerMax: number | null };
const checkTimer = (v: Timer, ctx: z.RefinementCtx) => {
  const p = timerProblem(v.timerMin, v.timerMax);
  if (p) ctx.addIssue({ code: "custom", path: [p.field], message: p.message });
};
// one rule per line: blank lines between them are dropped
const rulesOut = (rules: Record<string, string>) =>
  Object.fromEntries(Object.entries(rules).map(([l, text]) => [l, text.split("\n").map((r) => r.trim()).filter(Boolean).join("\n")])) as I18n;
const stepsOut = (steps: Array<Record<string, string>>) => steps.map((s): I18n => Object.fromEntries(Object.entries(s).filter(([, t]) => t)));

export const scenarioSchema = scenarioFields.superRefine(checkTimer).transform(({ timerMin, timerMax, steps, rules, ...v }) => ({
  ...v,
  rules: rulesOut(rules),
  steps: stepsOut(steps),
  timerMinMinutes: timerMin,
  timerMaxMinutes: timerMax,
}));

export type ScenarioInput = z.output<typeof scenarioSchema>;

/** The scenario editor's parts (docs/design/admin.md 6.5): each is its own autosave form. */
export const SCENARIO_PARTS = ["texts", "settings", "address"] as const;
export type ScenarioPart = (typeof SCENARIO_PARTS)[number];
export const SCENARIO_DRAFT_PREFIX = "uus-stsenaarium-";

const scenarioPartSchemas = {
  texts: scenarioFields
    .pick({ title: true, tagline: true, intro: true, setup: true, rules: true, steps: true })
    .transform(({ rules, steps, ...v }) => ({ ...v, rules: rulesOut(rules), steps: stepsOut(steps) })),
  settings: scenarioFields
    .pick({ timerMin: true, timerMax: true, coverKey: true })
    .superRefine(checkTimer)
    .transform(({ timerMin, timerMax, coverKey }) => ({ coverKey, timerMinMinutes: timerMin, timerMaxMinutes: timerMax })),
  address: scenarioFields.pick({ slug: true }),
} as const;

export const parseScenario = (input: unknown): FormResult<ScenarioInput> => parseWith(scenarioSchema, input);

export async function listScenarios(db: Q, packId: string): Promise<Scenario[]> {
  return db.select().from(scenarios).where(eq(scenarios.packId, packId)).orderBy(asc(scenarios.position), asc(scenarios.createdAt), asc(scenarios.id));
}

export async function getScenario(db: Q, packId: string, id: string): Promise<Scenario | null> {
  const [row] = await db
    .select()
    .from(scenarios)
    .where(and(eq(scenarios.id, id), eq(scenarios.packId, packId)))
    .limit(1);
  return row ?? null;
}

async function scenarioSlugTaken(db: Q, packId: string, slug: string, exceptId?: string) {
  const base = and(eq(scenarios.packId, packId), eq(scenarios.slug, slug));
  const [row] = await db
    .select({ id: scenarios.id })
    .from(scenarios)
    .where(exceptId ? and(base, ne(scenarios.id, exceptId)) : base)
    .limit(1);
  return !!row;
}

const SLUG_TAKEN = { slug: "Selles pakis on see slug juba kasutusel." };

export async function createScenario(db: Q, packId: string, input: ScenarioInput): Promise<FormResult<{ id: string }>> {
  if (await scenarioSlugTaken(db, packId, input.slug)) return fail(SLUG_TAKEN);
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${scenarios.position}), -1)::int` })
    .from(scenarios)
    .where(eq(scenarios.packId, packId));
  try {
    const [row] = await pg(db)
      .insert(scenarios)
      .values({ packId, ...input, position: max + 1 })
      .returning({ id: scenarios.id });
    return { ok: true, value: { id: row.id } };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

export async function updateScenario(db: Q, packId: string, id: string, input: ScenarioInput, now = new Date()): Promise<FormResult<{ id: string }>> {
  if (await scenarioSlugTaken(db, packId, input.slug, id)) return fail(SLUG_TAKEN);
  try {
    const rows = await pg(db)
      .update(scenarios)
      .set({ ...input, updatedAt: now })
      .where(and(eq(scenarios.id, id), eq(scenarios.packId, packId)))
      .returning({ id: scenarios.id });
    if (!rows.length) return fail({ _: "Stsenaariumi ei leitud." });
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
  return { ok: true, value: { id } };
}

async function renumber(db: Q, ids: string[]) {
  for (const [position, id] of ids.entries()) await db.update(scenarios).set({ position }).where(eq(scenarios.id, id));
}

export async function deleteScenario(db: Q, packId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.delete(scenarios).where(and(eq(scenarios.id, id), eq(scenarios.packId, packId)));
    await renumber(
      tx,
      (await listScenarios(tx, packId)).map((s) => s.id),
    );
  });
}

export async function moveScenario(db: Q, packId: string, id: string, dir: "up" | "down"): Promise<void> {
  await db.transaction(async (tx) => {
    const order = moveInOrder(
      (await listScenarios(tx, packId)).map((s) => s.id),
      id,
      dir,
    );
    if (order) await renumber(tx, order);
  });
}

// ---------------------------------------------------------------- drafts (docs/design/admin.md 2.3)

/** "+ Lisa stsenaarium": an empty scenario at the end of the pack, opened at once. */
export async function createDraftScenario(db: Q, packId: string, now = new Date()): Promise<{ id: string }> {
  const [{ max }] = await db
    .select({ max: sql<number>`coalesce(max(${scenarios.position}), -1)::int` })
    .from(scenarios)
    .where(eq(scenarios.packId, packId));
  for (;;) {
    const slug = `${SCENARIO_DRAFT_PREFIX}${Math.random().toString(36).slice(2, 8)}`;
    try {
      const [row] = await pg(db)
        .insert(scenarios)
        .values({ packId, slug, position: max + 1, createdAt: now, updatedAt: now })
        .returning({ id: scenarios.id });
      return row;
    } catch (e) {
      if (!isUniqueViolation(e)) throw e;
    }
  }
}

/** The title's address in this pack, or it with "-2", "-3"… */
async function freeScenarioSlug(db: Q, packId: string, base: string, exceptId: string): Promise<string | null> {
  for (let n = 1; n <= 50; n++) {
    const slug = n === 1 ? base : `${base}-${n}`;
    if (!(await scenarioSlugTaken(db, packId, slug, exceptId))) return slug;
  }
  return null;
}

/**
 * Saves one part of a scenario. Its address follows the Estonian title until edited by hand; once the pack has been in
 * the store, only a new scenario's placeholder still moves (a player may have a link to the rest). Answers the address.
 */
export async function updateScenarioPart(
  db: Q,
  packId: string,
  id: string,
  part: ScenarioPart,
  input: unknown,
  now = new Date(),
): Promise<FormResult<{ slug: string }>> {
  const current = await getScenario(db, packId, id);
  if (!current) return fail({ _: "Stsenaariumi ei leitud." });
  const parsed = parseWith(scenarioPartSchemas[part] as z.ZodType<Record<string, unknown>>, input);
  if (!parsed.ok) return parsed;
  const set: Record<string, unknown> = { ...parsed.value, updatedAt: now };

  if (part === "address") {
    if (await scenarioSlugTaken(db, packId, set.slug as string, id)) return fail(SLUG_TAKEN);
  } else if (part === "texts" && followsTitle(current.slug, current.title.et, SCENARIO_DRAFT_PREFIX)) {
    const [pack] = await db.select({ publishedAt: packs.publishedAt }).from(packs).where(eq(packs.id, packId)).limit(1);
    const base = slugFromTitle((set.title as { et?: string }).et ?? "");
    const moves = !pack?.publishedAt || current.slug.startsWith(SCENARIO_DRAFT_PREFIX);
    if (moves && base.length >= 2 && base !== slugFromTitle(current.title.et ?? "")) {
      const slug = await freeScenarioSlug(db, packId, base, id);
      if (slug) set.slug = slug;
    }
  }
  try {
    const [row] = await pg(db)
      .update(scenarios)
      .set(set)
      .where(and(eq(scenarios.id, id), eq(scenarios.packId, packId)))
      .returning({ slug: scenarios.slug });
    return { ok: true, value: row };
  } catch (e) {
    if (isUniqueViolation(e)) return fail(SLUG_TAKEN);
    throw e;
  }
}

/** New scenarios left with no title, story, steps or cover for over an hour go. */
export async function deleteEmptyDraftScenarios(db: Q, packId: string, now = new Date()): Promise<number> {
  const cutoff = new Date(now.getTime() - 60 * 60 * 1000);
  const gone = await pg(db)
    .delete(scenarios)
    .where(
      and(
        eq(scenarios.packId, packId),
        sql`${scenarios.slug} like ${`${SCENARIO_DRAFT_PREFIX}%`}`,
        sql`${scenarios.coverKey} is null`,
        lt(scenarios.createdAt, cutoff),
        sql`coalesce(${scenarios.title}->>'et', '') = ''`,
        sql`coalesce(${scenarios.intro}->>'et', '') = ''`,
        sql`jsonb_array_length(${scenarios.steps}) = 0`,
      ),
    )
    .returning({ id: scenarios.id });
  return gone.length;
}
