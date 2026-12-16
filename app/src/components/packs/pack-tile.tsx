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
import styles from "./pack-tile.module.css";

export type PackTileTexts = { price: Dict["common"]["price"]; worlds: Dict["common"]["worlds"] };

/** The price as a word: "Free", "€6.90", or "Yours" for a pack the player owns. */
export function priceLabel(pack: Pick<Pack, "priceCents">, locale: Locale, price: Dict["common"]["price"], owned: boolean): string {
  return owned ? price.owned : pack.priceCents === 0 ? price.free : formatPrice(pack.priceCents, locale);
}

/**
 * A pack as a photo tile (the store's grid, the row on Home): the photo with the title and its short description on it
 * (the owner's ask, 16.12: what the game is about, before opening it), and under it the world and the price.
 */
export function PackTile({ pack, locale, t, owned = false, href }: { pack: Pack; locale: Locale; t: PackTileTexts; owned?: boolean; href?: string }) {
  const world = WORLD_OF_KIND[pack.kind];
  const tagline = pick(pack.tagline, locale);
  return (
    <Link href={href ?? routes.pack(locale, pack.slug)} className={styles.tile}>
      <span className={styles.image}>
        <Photo photo={packPhoto(pack)} className={styles.photo} sizes="(min-width: 900px) 260px, 50vw" />
        <span className={styles.words}>
          <span className={`sg-title ${styles.title}`}>{pick(pack.title, locale)}</span>
          {tagline ? <span className={styles.tagline}>{tagline}</span> : null}
        </span>
      </span>
      <small className={styles.meta}>
        {t.worlds[world].title}, {priceLabel(pack, locale, t.price, owned)}
      </small>
    </Link>
  );
}
