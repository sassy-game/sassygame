import type { Locale } from "@/i18n/config";

const TAG: Record<Locale, string> = { et: "et-EE", en: "en-IE", ru: "ru-RU" };

/** "29. november 2026" / "29 November 2026" / "29 ноября 2026 г.", in Estonian time. */
export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(TAG[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Tallinn" }).format(date);
}

/** The media URL of an uploaded file (served by /media/<key>). */
export const mediaUrl = (key: string) => `/media/${key.split("/").map(encodeURIComponent).join("/")}`;
