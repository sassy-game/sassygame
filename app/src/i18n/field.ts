// Translated database texts: { et, en, ru }. A missing language falls back to Estonian, then English, then Russian,
// so a pack Maria has not translated yet still shows something.

import type { Locale } from "./config";

export type I18n = Partial<Record<Locale, string>>;

const FALLBACK: Locale[] = ["et", "en", "ru"];

/** The text in the wanted language, or the first non-empty fallback, or "". */
export function pick(value: I18n | null | undefined, locale: Locale): string {
  if (!value) return "";
  const own = value[locale]?.trim();
  if (own) return value[locale]!;
  for (const l of FALLBACK) {
    const v = value[l]?.trim();
    if (v) return value[l]!;
  }
  return "";
}

/** True when the wanted language itself has text (no fallback). */
export const hasLocale = (value: I18n | null | undefined, locale: Locale) => !!value?.[locale]?.trim();
