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
