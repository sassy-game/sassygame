import { notFound } from "next/navigation";
import { isLocale, type Locale } from "@/i18n/config";

/**
 * The page's locale, or a 404. Pages need their own check: a page renders alongside the layout, so a path such as
 * /favicon.ico reaches it with locale "favicon.ico" even though the layout already answers 404.
 */
export function localeOr404(value: string): Locale {
  if (!isLocale(value)) notFound();
  return value;
}
