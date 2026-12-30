import type { MetadataRoute } from "next";
import { getDb } from "@/db/client";
import { WORLDS } from "@/domain/game-kinds";
import { listPublishedPacks } from "@/domain/packs";
import { legalPageList } from "@/domain/pages";
import { publishedPostSlugs } from "@/domain/posts";
import { LOCALES, type Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { serverEnv } from "@/server/env";
import { logFailure } from "@/server/log";

// Every public page in every language, each with its language alternates. Read per request: posts change from the admin.

export const dynamic = "force-dynamic";

type Page = { path: (l: Locale) => string; lastModified?: Date };

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const site = serverEnv().SITE_URL;
  const pages: Page[] = [
    { path: routes.home },
    ...WORLDS.map((w) => ({ path: (l: Locale) => routes.world(l, w) })),
    { path: routes.store },
    { path: routes.giftCard },
    { path: routes.journal },
    { path: routes.install },
    { path: (l) => routes.withdraw(l) },
  ];

  try {
    const db = getDb();
    const [packs, posts, legal] = await Promise.all([listPublishedPacks(db), publishedPostSlugs(db), legalPageList(db)]);
    pages.push(...packs.map((p) => ({ path: (l: Locale) => routes.pack(l, p.slug), lastModified: p.updatedAt })));
    pages.push(...posts.map((p) => ({ path: (l: Locale) => routes.post(l, p.slug), lastModified: p.updatedAt })));
    pages.push(...legal.map((p) => ({ path: (l: Locale) => routes.legal(l, p.key), lastModified: p.updatedAt })));
  } catch (e) {
    // The fixed pages are still worth listing.
    logFailure("[sitemap] reading packs, posts and pages failed", e);
  }

  return pages.flatMap((page) => {
    const languages = Object.fromEntries(LOCALES.map((l) => [l, `${site}${page.path(l)}`]));
    return LOCALES.map((l) => ({
      url: `${site}${page.path(l)}`,
      ...(page.lastModified ? { lastModified: page.lastModified } : {}),
      alternates: { languages },
    }));
  });
}
