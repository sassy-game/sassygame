import Link from "next/link";
import { Pips } from "@/components/packs/pack-item";
import { priceLabel } from "@/components/packs/pack-tile";
import { Photo } from "@/components/photo/photo";
import { packPhoto, type PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import styles from "./store-cards.module.css";
import { EmojiText } from "@/components/content/emoji-text";

type Texts = Pick<Dict["common"], "price" | "worlds" | "intensity">;
const level = (t: Texts, n: number) => t.intensity.levels[Math.min(Math.max(n, 1), 5) as 1 | 2 | 3 | 4 | 5];

/** A best seller: a tall photo card with the world, the title, what it is about, how spicy, and the price. */
export function BestCard({ pack, locale, t, owned, priority = false }: { pack: Pack; locale: Locale; t: Texts; owned: boolean; priority?: boolean }) {
  const price = priceLabel(pack, locale, t.price, owned);
  const tagline = pick(pack.tagline, locale);
  return (
    <Link href={routes.pack(locale, pack.slug)} className={styles.best}>
      <Photo photo={packPhoto(pack)} className={styles.photo} sizes="(min-width: 900px) 400px, 78vw" priority={priority} />
      <span className={`sg-kicker ${styles.kicker}`}>{t.worlds[WORLD_OF_KIND[pack.kind]].title}</span>
      <span className={`sg-title ${styles.bestTitle}`}><EmojiText text={pick(pack.title, locale)} /></span>
      {tagline ? <span className={styles.sub}><EmojiText text={tagline} /></span> : null}
      <span className={styles.row}>
        <span className={styles.level}>
          <Pips level={pack.intensity} />
          {level(t, pack.intensity)}
        </span>
        <span className={`sg-chip ${pack.priceCents === 0 && !owned ? "sg-chip--red" : "sg-chip--glass"}`}>{price}</span>
      </span>
    </Link>
  );
}

/**
 * A world in the store: on a phone a row (the name and how many packs on the left, its photo melting in from the right),
 * from 900 px a tall card. The Game Room keeps its red light. `fan`: "every pack", three covers fanned instead of a photo.
 */
export function WorldLink({
  href,
  title,
  kicker,
  count,
  photo,
  red = false,
  fan,
}: {
  href: string;
  title: string;
  kicker: string;
  count: string;
  photo?: PhotoSource;
  red?: boolean;
  fan?: PhotoSource[];
}) {
  return (
    <Link href={href} className={styles.world} data-red={red ? "" : undefined} data-all={fan ? "" : undefined}>
      {photo ? <Photo photo={photo} className={styles.worldPhoto} sizes="(min-width: 900px) 25vw, 62vw" /> : null}
      {fan ? (
        <span className={styles.fan} aria-hidden="true">
          {fan.slice(0, 3).map((p, i) => (
            <Photo key={i} photo={p} className={styles.fanPhoto} sizes="80px" />
          ))}
        </span>
      ) : null}
      <span className={styles.words}>
        <span className={`sg-kicker ${styles.worldKicker}`}>{kicker}</span>
        <span className={`sg-title ${styles.worldTitle}`}>{title}</span>
        <span className={styles.count}>{count}</span>
      </span>
      <span className={styles.go} aria-hidden="true">
        <SiteIcon name="arrow" />
      </span>
    </Link>
  );
}
