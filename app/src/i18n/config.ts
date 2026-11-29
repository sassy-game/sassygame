// The languages. Every public page lives under /<locale>/…; "/" redirects to the visitor's language (src/proxy.ts).

export const LOCALES = ["et", "en", "ru"] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = "et";

export const LOCALE_NAMES: Record<Locale, string> = { et: "Eesti", en: "English", ru: "Русский" };

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && (LOCALES as readonly string[]).includes(v);

/** The cookie that remembers a chosen language. */
export const LOCALE_COOKIE = "sg_locale";

/** The best locale for an Accept-Language header, or the default. */
export function localeFromAcceptLanguage(header: string | null | undefined): Locale {
  if (!header) return DEFAULT_LOCALE;
  const wanted = header
    .split(",")
    .map((part) => {
      const [tag, q] = part.trim().split(";q=");
      return { lang: tag.toLowerCase().slice(0, 2), q: q ? Number(q) : 1 };
    })
    .filter((x) => !Number.isNaN(x.q))
    .sort((a, b) => b.q - a.q);
  for (const { lang } of wanted) if (isLocale(lang)) return lang;
  return DEFAULT_LOCALE;
}
