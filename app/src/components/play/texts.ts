import type { Duration } from "@/domain/play/duration";
import type { Dict } from "@/i18n/dict";

/** The players' texts (src/i18n/dict/game.ts), passed down from the server page. */
export type GameTexts = Dict["game"];

/**
 * Fills {name} placeholders, like fill() in src/i18n/dict.ts. Kept here so client components do not import dict.ts,
 * which would ship every dictionary of every area to the browser.
 */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in values ? String(values[k]) : `{${k}}`));
}

/** How long a scenario takes, in words: "10–20 min". */
export const minutesLabel = (t: GameTexts["scenarios"], d: Duration) =>
  d.min === d.max ? fill(t.minutesFixed, { n: d.min }) : fill(t.minutes, { min: d.min, max: d.max });
