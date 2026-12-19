import Image from "next/image";
import Link from "next/link";
import { formatDate, mediaUrl } from "@/components/content/format";
import { Photo } from "@/components/photo/photo";
import { photo, photoNameFor } from "@/components/photo/photos";
import type { Post } from "@/domain/posts";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import styles from "./post-card.module.css";
import { EmojiText } from "@/components/content/emoji-text";

const TINTS = ["questions", "games", "room"] as const;

/** A steady tint per post for the cover placeholder, so the list does not look like one colour. */
function tintOf(slug: string) {
  let h = 0;
  for (const ch of slug) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

/** The cover image, or one of the site's photos (17.12: the flame S on its own read as unfinished). */
export function PostCover({ post, sizes, priority = false }: { post: Pick<Post, "slug" | "coverKey">; sizes: string; priority?: boolean }) {
  return (
    <span className={styles.cover} data-world={tintOf(post.slug)}>
      {post.coverKey ? (
        <Image src={mediaUrl(post.coverKey)} alt="" fill sizes={sizes} className={styles.image} unoptimized priority={priority} />
      ) : (
        <Photo photo={photo(photoNameFor(post.slug, tintOf(post.slug)))} className={styles.photo} sizes={sizes} priority={priority} />
      )}
    </span>
  );
}

/** Posts in a grid: one column on phones, as many as fit from 720px. `compact`: small covers beside the text on phones. */
export function PostList({
  posts,
  locale,
  headingLevel,
  compact = false,
  fill = false,
}: {
  posts: Post[];
  locale: Locale;
  headingLevel?: 2 | 3;
  compact?: boolean;
  /** A few posts share the whole width (the home page), instead of leaving the rest of the row empty. */
  fill?: boolean;
}) {
  return (
    <ul className={[styles.list, compact && styles.compact, fill && styles.fill].filter(Boolean).join(" ")}>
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
          <Heading className={styles.title}><EmojiText text={pick(post.title, locale)} /></Heading>
          <p className={styles.excerpt}><EmojiText text={pick(post.excerpt, locale)} /></p>
        </div>
      </Link>
    </article>
  );
}
