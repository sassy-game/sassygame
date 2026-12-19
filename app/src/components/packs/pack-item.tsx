import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import type { Dict } from "@/i18n/dict";
import styles from "./pack-item.module.css";
import { EmojiText } from "@/components/content/emoji-text";

/** The pack's photo as a small rounded thumb (rows on My games). */
export function PackThumb({ pack }: { pack: Pick<Pack, "slug" | "kind" | "coverKey"> }) {
  return <Photo photo={packPhoto(pack)} className={styles.thumb} sizes="60px" />;
}

/** The intensity as five marks, for the eye; the word next to it says it for everyone. */
export function Pips({ level }: { level: number }) {
  return (
    <span className={styles.pips} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} data-on={i <= level ? "" : undefined} />
      ))}
    </span>
  );
}

/**
 * A pack as a row of a grouped list (My games): its photo, title, tagline, intensity and, on the right,
 * the price ("Free", "€4.90", or "Yours" with a tick) or `action` in its place. The whole row opens `href`.
 */
export function PackItem({
  pack,
  locale,
  t,
  owned = false,
  href,
  sub,
  action,
}: {
  pack: Pack;
  locale: Locale;
  t: Pick<Dict["common"], "price" | "intensity">;
  owned?: boolean;
  href?: string;
  /** A line in place of the tagline and intensity (My games: "Played yesterday"). */
  sub?: string;
  action?: string;
}) {
  const level = t.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5];
  const price = action ?? (owned ? t.price.owned : pack.priceCents === 0 ? t.price.free : formatPrice(pack.priceCents, locale));
  return (
    <Link
      href={href ?? routes.pack(locale, pack.slug)}
      className={styles.item}
    >
      <PackThumb pack={pack} />
      <span className={styles.body}>
        <span className={styles.title}><EmojiText text={pick(pack.title, locale)} /></span>
        {sub ? (
          <span className={styles.sub}><EmojiText text={sub} /></span>
        ) : (
          <>
            <span className={styles.sub}>{pick(pack.tagline, locale)}</span>
            <span className={styles.meta}>
              <Pips level={pack.intensity} />
              {level}
            </span>
          </>
        )}
      </span>
      <span className={styles.price} data-owned={!action && owned ? "" : undefined}>
        {!action && owned && <SiteIcon name="check" size={16} />}
        {price}
      </span>
    </Link>
  );
}
