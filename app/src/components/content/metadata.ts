import type { Metadata } from "next";
import { DEFAULT_LOCALE, LOCALES, type Locale } from "@/i18n/config";

// Page metadata for public pages: title, description, the language alternates and Open Graph in the page's language.
// Paths are relative; the layout sets metadataBase to SITE_URL.

const OG_LOCALE: Record<Locale, string> = { et: "et_EE", en: "en_GB", ru: "ru_RU" };

/**
 * The picture a shared link shows (Telegram, WhatsApp, iMessage, Slack …) when the page has none of its own:
 * public/og/share-2.jpg, 1200 × 630: a hand of three cards with the site's own photos, and the logo; no other words.
 * Its source is docs/design/share-image.html.
 * src/proxy.ts keeps /og/ out of the staging gate: a chat app fetches the picture without a cookie.
 * A changed picture needs a new file name, because chat apps keep what they fetched for an address.
 */
export const SHARE_IMAGE = { url: "/og/share-2.jpg", width: 1200, height: 630, type: "image/jpeg", alt: "SASSYGAME" };

/**
 * Open Graph for a whole layout: the site's name and the share picture. A page under it that sets only a title and a
 * description shows both in its link preview as well: Next copies them into og:title and og:description.
 */
export const siteOpenGraph = (locale: Locale) => ({ siteName: "SASSYGAME", type: "website" as const, locale: OG_LOCALE[locale], images: [SHARE_IMAGE] });

/** The same page without the language prefix: src/proxy.ts sends it to the visitor's language (hreflang x-default). */
const unprefixed = (path: string) => path.replace(new RegExp(`^/${DEFAULT_LOCALE}(?=/|$)`), "") || "/";

type Options = {
  locale: Locale;
  /** The page's URL in a given language, e.g. (l) => routes.post(l, slug). */
  path: (l: Locale) => string;
  /** A page title (the layout adds " · SASSYGAME"), or { absolute } for the home page. */
  title: string | { absolute: string };
  description?: string;
  /** The page's own picture for link previews (relative is fine); without one the preview shows SHARE_IMAGE. */
  image?: string;
  article?: { publishedTime?: string; modifiedTime?: string; authors?: string[] };
};

export function pageMetadata({ locale, path, title, description, image, article }: Options): Metadata {
  const url = path(locale);
  const ogTitle = typeof title === "string" ? `${title} · SASSYGAME` : title.absolute;
  const images = [image ? { url: image } : SHARE_IMAGE];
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
    twitter: { card: "summary_large_image", title: ogTitle, description, images },
  };
}
