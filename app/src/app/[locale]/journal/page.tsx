import type { Metadata } from "next";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { PostList } from "@/components/journal/post-card";
import styles from "@/components/journal/journal.module.css";
import { getDb } from "@/db/client";
import { listPublishedPosts } from "@/domain/posts";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).journal;
  return pageMetadata({ locale, path: routes.journal, title: t.title, description: t.lead });
}

export default async function JournalPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = localeOr404((await params).locale);
  const t = getDict(locale).journal;
  const posts = await listPublishedPosts(getDb());

  return (
    <div className="sg-page">
      <header className={styles.intro}>
        <h1 className={styles.masthead}>{t.title}</h1>
        <p className="sg-lead">{t.lead}</p>
      </header>
      {posts.length > 0 ? <PostList posts={posts} locale={locale} headingLevel={2} /> : <p className="sg-note">{t.empty}</p>}
    </div>
  );
}
