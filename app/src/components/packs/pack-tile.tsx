import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import type { Pack } from "@/domain/packs";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { Pips } from "./pack-item";
import styles from "./pack-tile.module.css";
import { EmojiText } from "@/components/content/emoji-text";

export type PackTileTexts = { price: Dict["common"]["price"]; worlds: Dict["common"]["worlds"] };

/** The price as a word: "Free", "€6.90", or "Yours" for a pack the player owns. */
export function priceLabel(pack: Pick<Pack, "priceCents">, locale: Locale, price: Dict["common"]["price"], owned: boolean): string {
  return owned ? price.owned : pack.priceCents === 0 ? price.free : formatPrice(pack.priceCents, locale);
}

/**
 * A pack as a photo tile (the store's grid, the row on Home): the photo with the title and its short description on it
 * (the owner's ask, 16.12: what the game is about, before opening it), and under it the world and the price.
 * `spice` (the store, 19.12): the price goes on the photo as a chip, and under it how spicy the pack is, the same five
 * marks as on the pack's page; `showWorld` adds the world on the photo (every pack together).
 */
export function PackTile({
  pack,
  locale,
  t,
  owned = false,
  href,
  spice,
  showWorld = false,
}: {
  pack: Pack;
  locale: Locale;
  t: PackTileTexts;
  owned?: boolean;
  href?: string;
  spice?: Dict["common"]["intensity"];
  showWorld?: boolean;
}) {
  const world = WORLD_OF_KIND[pack.kind];
  const tagline = pick(pack.tagline, locale);
  const price = priceLabel(pack, locale, t.price, owned);
  return (
    <Link href={href ?? routes.pack(locale, pack.slug)} className={styles.tile}>
      <span className={styles.image}>
        <Photo photo={packPhoto(pack)} className={styles.photo} sizes="(min-width: 900px) 260px, 50vw" />
        {spice ? <span className={`sg-chip ${pack.priceCents === 0 && !owned ? "sg-chip--red" : "sg-chip--glass"} ${styles.price}`}>{price}</span> : null}
        <span className={styles.words}>
          {showWorld ? <span className={`sg-kicker ${styles.world}`}>{t.worlds[world].title}</span> : null}
          <span className={`sg-title ${styles.title}`}><EmojiText text={pick(pack.title, locale)} /></span>
          {tagline ? <span className={styles.tagline}><EmojiText text={tagline} /></span> : null}
        </span>
      </span>
      {spice ? (
        <small className={`${styles.meta} ${styles.spice}`}>
          <Pips level={pack.intensity} />
          {spice.levels[Math.min(Math.max(pack.intensity, 1), 5) as 1 | 2 | 3 | 4 | 5]}
        </small>
      ) : (
        <small className={styles.meta}>
          {t.worlds[world].title}, {price}
        </small>
      )}
    </Link>
  );
}
