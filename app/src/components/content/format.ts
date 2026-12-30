import type { Locale } from "@/i18n/config";

const TAG: Record<Locale, string> = { et: "et-EE", en: "en-IE", ru: "ru-RU" };

/** "29. november 2026" / "29 November 2026" / "29 ноября 2026 г.", in Estonian time. */
export function formatDate(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(TAG[locale], { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Tallinn" }).format(date);
}

const ET_UNTIL = ["jaanuarini", "veebruarini", "märtsini", "aprillini", "maini", "juunini", "juulini", "augustini", "septembrini", "oktoobrini", "novembrini", "detsembrini"];

/** The last day something works, as part of a sentence: "23. detsembrini 2027" / "until 23 December 2027" / "до 23 декабря 2027 г.". */
export function formatUntil(date: Date, locale: Locale): string {
  if (locale === "en") return `until ${formatDate(date, locale)}`;
  if (locale === "ru") return `до ${formatDate(date, locale)}`;
  const part = (type: "day" | "month" | "year") => Number(new Intl.DateTimeFormat("en-GB", { [type]: "numeric", timeZone: "Europe/Tallinn" }).format(date));
  return `${part("day")}. ${ET_UNTIL[part("month") - 1]} ${part("year")}`;
}

const ET_ON = ["jaanuaril", "veebruaril", "märtsil", "aprillil", "mail", "juunil", "juulil", "augustil", "septembril", "oktoobril", "novembril", "detsembril"];

/** A near day as part of a sentence: "(hiljemalt) 29. detsembril" / "(by) 29 December" / "(до) 29 декабря"; with its year when asked. */
export function formatOnDay(date: Date, locale: Locale, year = false): string {
  if (locale !== "et") return year ? formatDate(date, locale) : new Intl.DateTimeFormat(TAG[locale], { day: "numeric", month: "long", timeZone: "Europe/Tallinn" }).format(date);
  const part = (type: "day" | "month" | "year") => Number(new Intl.DateTimeFormat("en-GB", { [type]: "numeric", timeZone: "Europe/Tallinn" }).format(date));
  return `${part("day")}. ${ET_ON[part("month") - 1]}${year ? ` ${part("year")}` : ""}`;
}

/** A moment, in Estonian time: "30. detsember 2026 kell 14.32" / "30 December 2026 at 14:32" / "30 декабря 2026 г. в 14:32". */
export function formatMoment(date: Date, locale: Locale): string {
  const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Europe/Tallinn" }).format(date);
  const day = formatDate(date, locale);
  return locale === "et" ? `${day} kell ${time.replace(":", ".")}` : locale === "ru" ? `${day} в ${time}` : `${day} at ${time}`;
}

/** The media URL of an uploaded file (served by /media/<key>). */
export const mediaUrl = (key: string) => `/media/${key.split("/").map(encodeURIComponent).join("/")}`;
