import type { Locale } from "@/i18n/config";

const TAG: Record<Locale, string> = { et: "et-EE", en: "en-IE", ru: "ru-RU" };

/** 690 → "6,90 €" (et) / "€6.90" (en). Euros only. */
export function formatPrice(cents: number, locale: Locale): string {
  return new Intl.NumberFormat(TAG[locale], { style: "currency", currency: "EUR" }).format(cents / 100);
}

/** 2500 → "25 €", 1250 → "12,50 €": no empty cents (a gift card's amount). The space never breaks a line. */
export const formatPriceShort = (cents: number, locale: Locale) => formatPrice(cents, locale).replace(/[.,]00(?!\d)/, "").replace(/ /g, "\u00a0");

/** "6,90" / "6.90" / "6" → 690; null when not a non-negative amount with at most 2 decimals. */
export function parseEuros(input: string): number | null {
  const v = input.trim().replace(",", ".");
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(v)) return null;
  return Math.round(Number(v) * 100);
}
