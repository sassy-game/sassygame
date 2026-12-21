import { sql, type SQL } from "drizzle-orm";
import type { Q } from "@/db/client";
import { cards } from "@/db/schema";
import { LOCALES, type Locale } from "@/i18n/config";

// How far each pack's cards are translated: per language, how many cards have their text (the phone list's meters,
// phone-pass 3.5). The rule is the card table's "Tõlge puudu" and the overview's (domain/admin/dashboard.ts).

export type Coverage = { total: number } & Record<Locale, number>;

const text = (col: typeof cards.body, lang: string) => sql`btrim(coalesce(${col}->>${lang}, ''))`;

function missingIn(l: Locale): SQL {
  return sql`(case when ${cards.type} = 'choice' then ${text(cards.optionA, l)} = '' or ${text(cards.optionB, l)} = ''
    else ${text(cards.body, l)} = '' or (${cards.type} in ('guess', 'task', 'challenge') and ${text(cards.optionA, "et")} <> '' and (${text(cards.optionA, l)} = '' or ${text(cards.optionB, l)} = '')) end)`;
}

const done = (l: Locale) => sql<number>`(count(*) filter (where not ${missingIn(l)}))::int`;

/** Every pack with cards: its card count and, per language, the cards that have their text. */
export async function cardCoverage(db: Q): Promise<Map<string, Coverage>> {
  const rows = await db
    .select({ packId: cards.packId, total: sql<number>`count(*)::int`, et: done("et"), en: done("en"), ru: done("ru") })
    .from(cards)
    .groupBy(cards.packId);
  return new Map(rows.map(({ packId, ...c }) => [packId, c]));
}

/** The same for a pack's own texts (a scenario pack has no cards): how many of them are written in each language. */
export function textCoverage(values: Partial<Record<Locale, string>>[]): Coverage {
  const c = { total: values.length } as Coverage;
  for (const l of LOCALES) c[l] = values.filter((v) => !!v[l]?.trim()).length;
  return c;
}
