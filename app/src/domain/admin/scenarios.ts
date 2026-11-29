import { and, asc, eq, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { scenarios } from "@/db/schema";
import type { I18n } from "@/i18n/field";
import { cleanText, fail, type FormResult, i18nField, isUniqueViolation, optionalIntField, parseWith, slugField } from "./form";
import { pg } from "./db";
import { moveInOrder } from "./order";
import { coverField } from "./packs";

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

export const scenarioSchema = z
  .object({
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
  })
  .superRefine((v, ctx) => {
    const p = timerProblem(v.timerMin, v.timerMax);
    if (p) ctx.addIssue({ code: "custom", path: [p.field], message: p.message });
  })
  .transform(({ timerMin, timerMax, steps, rules, ...v }) => ({
    ...v,
    // one rule per line: blank lines between them are dropped
    rules: Object.fromEntries(Object.entries(rules).map(([l, text]) => [l, text.split("\n").map((r) => r.trim()).filter(Boolean).join("\n")])) as I18n,
    steps: steps.map((s): I18n => Object.fromEntries(Object.entries(s).filter(([, t]) => t))),
    timerMinMinutes: timerMin,
    timerMaxMinutes: timerMax,
  }));

export type ScenarioInput = z.output<typeof scenarioSchema>;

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
