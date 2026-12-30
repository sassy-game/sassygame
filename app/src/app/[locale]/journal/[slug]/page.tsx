import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Body } from "@/components/content/body";
import { formatDate, mediaUrl } from "@/components/content/format";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { PackRow, SectionHead } from "@/components/content/pack-row";
import { bodySummary } from "@/components/content/parse-body";
import prose from "@/components/content/prose.module.css";
import styles from "@/components/journal/journal.module.css";
import { PostCover } from "@/components/journal/post-card";
import { getDb } from "@/db/client";
import { ownedPackIds } from "@/domain/packs";
import { getPublishedPost, relatedPacks } from "@/domain/posts";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { SubBar } from "@/components/site/sub-bar";
import { EmojiText } from "@/components/content/emoji-text";

type Params = Promise<{ locale: string; slug: string }>;

/** One read per request, shared by the metadata and the page. */
const loadPost = cache((slug: string) => getPublishedPost(getDb(), slug));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: raw, slug } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const post = await loadPost(slug);
  if (!post) return {};
  const published = post.publishedAt ?? post.createdAt;
  return pageMetadata({
    locale,
    path: (l) => routes.post(l, post.slug),
    title: pick(post.title, locale),
    description: pick(post.excerpt, locale) || bodySummary(pick(post.body, locale)),
    image: post.coverKey ? mediaUrl(post.coverKey) : undefined,
    article: {
      publishedTime: published.toISOString(),
      modifiedTime: post.updatedAt.toISOString(),
      authors: post.authorName ? [post.authorName] : undefined,
    },
  });
}

export default async function PostPage({ params }: { params: Params }) {
  const { locale: raw, slug } = await params;
  const locale = localeOr404(raw);
  const post = await loadPost(slug);
  if (!post) notFound();

  const dict = getDict(locale);
  const t = dict.journal;
  const db = getDb();
  const user = await currentUser();
  const [packs, owned] = await Promise.all([relatedPacks(db, post), ownedPackIds(db, user?.id)]);
  const published = post.publishedAt ?? post.createdAt;
  const excerpt = pick(post.excerpt, locale);

  return (
    <>
    <SubBar back={routes.journal(locale)} backLabel={t.back} label={dict.common.nav.journal} menu={locale} />
    <div className="sg-page">
      <article className={styles.article}>
        <Link href={routes.journal(locale)} className={styles.back}>
          <span aria-hidden="true">←</span>
          {t.back}
        </Link>
        {/* the photo first, then the title (Maria, 23.12), in every article: one of the site's photos until it has its own (29.12) */}
        <div className={styles.cover}>
          <PostCover post={post} sizes="(min-width: 760px) 720px, 100vw" priority />
        </div>
        <header className={styles.header}>
          <p className={styles.meta}>
            <time dateTime={published.toISOString()}>{formatDate(published, locale)}</time>
            {post.authorName && (
              <>
                <span aria-hidden="true"> · </span>
                {fill(t.by, { name: post.authorName })}
              </>
            )}
          </p>
          <h1 className={styles.title}><EmojiText text={pick(post.title, locale)} /></h1>
          {excerpt && (
            <p className={styles.standfirst}>
              <EmojiText text={excerpt} />
            </p>
          )}
        </header>

        <Body className={`${prose.prose} ${styles.body}`} text={pick(post.body, locale)} />
      </article>

      {packs.length > 0 && (
        <section className={styles.related} aria-labelledby="related-title">
          <SectionHead id="related-title" title={t.related.title} lead={t.related.lead} />
          <PackRow packs={packs} locale={locale} t={{ price: dict.common.price, worlds: dict.common.worlds }} owned={owned} />
        </section>
      )}
    </div>
    </>
  );
}
