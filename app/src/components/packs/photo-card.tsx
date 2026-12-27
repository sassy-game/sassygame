import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import styles from "./photo-card.module.css";
import { EmojiText } from "@/components/content/emoji-text";

/**
 * Direction F's photo card: one photo, white type on it, nothing else. A kicker in spaced capitals, the title in Oswald,
 * a line under it; glass chips bottom left, a white round arrow bottom right, an optional red tag ("New", "Popular").
 * Used for the three worlds on Home and for packs on the world pages and the store; without `href` it is a picture of
 * one (the admin's "Nii näeb poes").
 */
export function PhotoCard({
  href,
  photo,
  title,
  kicker,
  sub,
  chips = [],
  tag,
  size = "m",
  priority = false,
}: {
  href?: string;
  photo: PhotoSource;
  title: string;
  kicker?: string;
  sub?: string;
  chips?: string[];
  tag?: string;
  /** "xl": the worlds on Home, tall, wide bands on a phone; "l": 236 px; "m": 210 px (packs). */
  size?: "m" | "l" | "xl";
  priority?: boolean;
}) {
  const inside = (
    <>
      <Photo photo={photo} className={styles.photo} sizes={size === "xl" ? "(min-width: 720px) 34vw, 100vw" : "(min-width: 900px) 520px, 100vw"} priority={priority} />
      {tag && <span className={styles.tag}>{tag}</span>}
      <span className={styles.body}>
        {kicker && <span className={`sg-kicker ${styles.kicker}`}>{kicker}</span>}
        <span className={`sg-title ${styles.title}`} data-long={title.length > 14 ? "" : undefined}>
          <EmojiText text={title} />
        </span>
        {sub && (
          <span className={styles.sub}>
            <EmojiText text={sub} />
          </span>
        )}
      </span>
      {chips.length > 0 && (
        <span className={styles.chips}>
          {chips.map((c) => (
            <span key={c} className="sg-chip sg-chip--glass">
              {c}
            </span>
          ))}
        </span>
      )}
      <span className={styles.go} aria-hidden="true">
        <SiteIcon name="arrow" />
      </span>
    </>
  );
  return href ? (
    <Link href={href} className={styles.card} data-size={size}>
      {inside}
    </Link>
  ) : (
    <div className={styles.card} data-size={size}>
      {inside}
    </div>
  );
}
