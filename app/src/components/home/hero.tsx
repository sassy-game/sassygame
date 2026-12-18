import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { UnderBar } from "@/components/site/under-bar";
import styles from "./hero.module.css";

/**
 * The first screen of the home page (direction F): one photo, the owner's choice (admin, Pildid), running up under the
 * top bar, which is see-through over it like on a world page (UnderBar), with the words at its foot. A phone shows the
 * photo across the whole screen; a wide screen shows it whole at the right, on black, with the words on the left
 * (18.12: one photo like the world pages, in place of the collage of three photos and a game card). The main action is
 * the free starter pack, else the store.
 */
export function Hero({
  kicker,
  title,
  lead,
  cta,
  browse,
  photo,
}: {
  kicker: string;
  title: string;
  lead: string;
  cta: { href: string; label: string };
  browse: { href: string; label: string };
  photo: PhotoSource;
}) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <Photo photo={photo} className={styles.photo} sizes="(min-width: 900px) 89vh, 100vw" priority />
      <div className={styles.text}>
        <UnderBar />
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
    </section>
  );
}
