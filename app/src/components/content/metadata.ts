import type { Metadata } from "next";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";

// Page metadata for public pages: title, description, the language alternates and Open Graph in the page's language.
// Paths are relative; the layout sets metadataBase to SITE_URL.

const OG_LOCALE: Record<Locale, string> = { et: "et_EE", en: "en_GB", ru: "ru_RU" };

/** The same page without the language prefix: src/proxy.ts sends it to the visitor's language (hreflang x-default). */
const unprefixed = (path: string) => path.replace(new RegExp(`^/${DEFAULT_LOCALE}(?=/|$)`), "") || "/";

type Options = {
  locale: Locale;
  /** The page's URL in a given language, e.g. (l) => routes.post(l, slug). */
  path: (l: Locale) => string;
  /** A page title (the layout adds " · SASSYGAME"), or { absolute } for the home page. */
  title: string | { absolute: string };
  description?: string;
  /** An image URL for link previews (relative is fine). */
  image?: string;
  article?: { publishedTime?: string; modifiedTime?: string; authors?: string[] };
};

export function pageMetadata({ locale, path, title, description, image, article }: Options): Metadata {
  const url = path(locale);
  const ogTitle = typeof title === "string" ? `${title} · SASSYGAME` : title.absolute;
  const images = image ? [{ url: image }] : undefined;
  const common = {
    siteName: "SASSYGAME",
    title: ogTitle,
    description,
    url,
    locale: OG_LOCALE[locale],
    alternateLocale: LOCALES.filter((l) => l !== locale).map((l) => OG_LOCALE[l]),
    images,
  };
  return {
    title,
    description,
    alternates: {
      canonical: url,
      languages: { ...Object.fromEntries(LOCALES.map((l) => [l, path(l)])), "x-default": unprefixed(path(DEFAULT_LOCALE)) },
    },
    openGraph: article ? { ...common, type: "article", ...article } : { ...common, type: "website" },
    twitter: { card: image ? "summary_large_image" : "summary", title: ogTitle, description, images: image ? [image] : undefined },
  };
}
