import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";

/**
 * The page's locale, or a 404. The layout checks it too, but a page renders alongside its layout, so an address like
 * /favicon.ico/… would otherwise reach the page with a locale that has no dictionary.
 */
export async function pageLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  return locale;
}
