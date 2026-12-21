import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import { packPhoto, type PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import type { BundleOffer } from "@/domain/bundle";
import type { World } from "@/domain/game-kinds";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import styles from "./bundle.module.css";

// The bundle "Kolm maailma" (canvas page b5): three cards held as a hand are its picture everywhere: in the store's offer,
// on top of the choice, and small in the line under a pack's buy button and in the choice's bottom bar.

/** One card of the hand: a pack's photo (and its name), or the empty place of a world still to pick. */
export type FanCard = { world: string; photo?: PhotoSource; title?: string };

/** Three cards held as a hand, the middle one on top. `labels`: each card's world and pack name on it. */
export function BundleFan({ cards, size = "md", labels = false }: { cards: FanCard[]; size?: "sm" | "md" | "lg"; labels?: boolean }) {
  return (
    <span className={styles.fan} data-size={size} aria-hidden="true">
      {cards.map((c, i) =>
        c.photo ? (
          <span key={i} className={styles.card}>
            <Photo photo={c.photo} className={styles.cover} sizes="140px" />
            {labels && c.title ? (
              <span className={styles.label}>
                <small>{c.world}</small>
                <b>{c.title}</b>
              </span>
            ) : null}
          </span>
        ) : (
          <span key={i} className={`${styles.card} ${styles.empty}`}>
            <span className={styles.plus}>
              <svg viewBox="0 0 24 24" width="18" height="18">
                <path d="M12 5v14M5 12h14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </span>
            {c.world}
          </span>
        ),
      )}
    </span>
  );
}

/** The same hand, small (the line under a buy button, the choice's bottom bar). */
export function BundleMinis({ photos }: { photos: (PhotoSource | null)[] }) {
  return (
    <span className={styles.minis} aria-hidden="true">
      {photos.map((p, i) => (
        <span key={i} className={styles.mini} data-empty={p ? undefined : ""}>
          {p ? <Photo photo={p} className={styles.cover} sizes="40px" /> : null}
        </span>
      ))}
    </span>
  );
}

/** Each world's first pack this person can pick: the hand the offer shows before anything is picked. */
export function offerHand(offer: BundleOffer, first?: Pick<Pack, "id">): Pack[] {
  return offer.worlds.map((w) => {
    const open = w.options.filter((o) => !o.owned);
    return (open.find((o) => o.pack.id === first?.id) ?? open[0] ?? w.options[0]).pack;
  });
}

const worldName = (t: Dict, w: World) => t.common.worlds[w].title;

/** The store's offer, right after its welcome. Only when this person can take it (bundle.ts `available`). */
export function BundleBanner({ offer, locale, t }: { offer: BundleOffer; locale: Locale; t: Dict }) {
  const b = t.store.bundle;
  const hand = offerHand(offer);
  return (
    <section className={`sg-glow ${styles.banner}`} aria-labelledby="bundle-title">
      <BundleFan size="sm" cards={hand.map((p, i) => ({ world: worldName(t, offer.worlds[i].world), photo: packPhoto(p) }))} />
      <h2 id="bundle-title" className={`sg-title ${styles.bannerTitle}`}>
        {pick(offer.settings.title, locale)}
      </h2>
      <p className={styles.bannerText}>{pick(offer.settings.text, locale)}</p>
      <p className={styles.bannerPrice}>
        {formatPrice(offer.settings.priceCents, locale)}
        <span>{b.priceLabel}</span>
      </p>
      <Link href={routes.bundle(locale)} className="sg-btn sg-btn--white">
        {b.choose}
      </Link>
    </section>
  );
}

/** A pack page's quiet line under its buy button: the same choice, this pack already picked. */
export function BundleLine({ offer, pack, locale, t }: { offer: BundleOffer; pack: Pack; locale: Locale; t: Dict }) {
  const b = t.store.bundle;
  const hand = offerHand(offer, pack);
  return (
    <Link href={routes.bundle(locale, pack.slug)} className={styles.line}>
      <BundleMinis photos={hand.map((p) => packPhoto(p))} />
      <span className={styles.lineText}>
        <b>{`${pick(offer.settings.title, locale)}: ${formatPrice(offer.settings.priceCents, locale)}`}</b>
        <small>{b.lineText}</small>
      </span>
      <SiteIcon name="right" size={18} className={styles.chev} />
    </Link>
  );
}
