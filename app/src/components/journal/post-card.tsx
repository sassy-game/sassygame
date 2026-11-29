import Image from "next/image";
import Link from "next/link";
import { formatDate, mediaUrl } from "@/components/content/format";
import { Pip } from "@/components/content/pip";
import type { Post } from "@/domain/posts";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import styles from "./post-card.module.css";

const TINTS = ["questions", "games", "room"] as const;

/** A steady tint per post for the cover placeholder, so the list does not look like one colour. */
function tintOf(slug: string) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** The cover image, or a typographic placeholder with the flame S. */
export function PostCover({ post, sizes, priority = false }: { post: Pick<Post, "slug" | "coverKey">; sizes: string; priority?: boolean }) {
  return (
    <span className={styles.cover} data-world={tintOf(post.slug)}>
      {post.coverKey ? (
        <Image src={mediaUrl(post.coverKey)} alt="" fill sizes={sizes} className={styles.image} unoptimized priority={priority} />
      ) : (
        <Pip size={120} className={styles.pip} />
      )}
    </span>
  );
}

/** Posts in a grid: one column on phones, as many as fit from 720px. `compact`: small covers beside the text on phones. */
export function PostList({ posts, locale, headingLevel, compact = false }: { posts: Post[]; locale: Locale; headingLevel?: 2 | 3; compact?: boolean }) {
  return (
    <ul className={compact ? `${styles.list} ${styles.compact}` : styles.list}>
      {posts.map((post) => (
        <li key={post.id}>
          <PostCard post={post} locale={locale} headingLevel={headingLevel} />
        </li>
      ))}
    </ul>
  );
}

/** A journal post in a list: cover, date, title, excerpt. */
export function PostCard({ post, locale, headingLevel = 3 }: { post: Post; locale: Locale; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  const date = post.publishedAt ?? post.createdAt;
  return (
    <article className={styles.card}>
      <Link href={routes.post(locale, post.slug)} className={styles.link}>
        <PostCover post={post} sizes="(min-width: 900px) 360px, 100vw" />
        <div className={styles.body}>
          <time className={styles.date} dateTime={date.toISOString()}>
            {formatDate(date, locale)}
          </time>
          <Heading className={styles.title}>{pick(post.title, locale)}</Heading>
          <p className={styles.excerpt}>{pick(post.excerpt, locale)}</p>
        </div>
      </Link>
    </article>
  );
}
