import Link from "next/link";
import { Mark } from "@/components/brand/logo";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import styles from "./hero.module.css";

/** What the hero's game card shows: its kind, its line, its pack and place there, where it leads, its photo. */
export type HeroCardView = { label: string; line: string; pack: string; place: string; href: string; photo: PhotoSource };

/**
 * The first screen of the home page (direction F, 16.12). On a phone and a tablet the owner's photo fills the screen and
 * the words sit at its foot; from 1200 px it is a collage: the photo, the words on black with a game card, two more
 * photos. The photos are the owner's choice (admin, Pildid). The main action is the free starter pack, else the store.
 * The game card (17.12, option D) is a real line from her packs on a photo, a different one each visit; it opens its pack.
 */
export function Hero({
  kicker,
  title,
  lead,
  cta,
  browse,
  card,
  photos,
}: {
  kicker: string;
  title: string;
  lead: string;
  cta: { href: string; label: string };
  browse: { href: string; label: string };
  /** The game card of the wide collage, or none when no card fits. */
  card: HeroCardView | null;
  photos: { main: PhotoSource; side: readonly [PhotoSource, PhotoSource] };
}) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.mainCell}>
        <Photo photo={photos.main} className={styles.photo} sizes="(min-width: 1200px) 36vw, 100vw" priority />
      </div>
      <div className={styles.textCell}>
        <div className={styles.text}>
          <span className={`sg-kicker ${styles.kicker}`}>{kicker}</span>
          <h1 id="hero-title" className={styles.title}>
            {title}
          </h1>
          <p className={styles.lead}>{lead}</p>
          <div className={styles.actions}>
            <Link className="sg-btn sg-btn--primary" href={cta.href}>
              <SiteIcon name="play" />
              {cta.label}
            </Link>
            <Link className={`sg-btn sg-btn--text ${styles.browse}`} href={browse.href}>
              {browse.label}
              <SiteIcon name="arrow" />
            </Link>
          </div>
        </div>
        {card && (
          <div className={styles.cardSlot}>
            <Link className={styles.card} href={card.href}>
              <Photo photo={card.photo} className={styles.cardPhoto} sizes="240px" />
              <span className={styles.cardTop}>
                <Mark size={20} />
                {card.label}
              </span>
              <span className={styles.cardLine}>{card.line}</span>
              <span className={styles.cardFoot}>
                <span>{card.pack}</span>
                <span>{card.place}</span>
              </span>
            </Link>
          </div>
        )}
      </div>
      {photos.side.map((p, i) => (
        <div key={i} className={styles.sideCell}>
          <Photo photo={p} className={styles.photo} sizes="(min-width: 1200px) 26vw, 1px" />
        </div>
      ))}
    </section>
  );
}
