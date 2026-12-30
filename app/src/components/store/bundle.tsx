import type { CSSProperties } from "react";
import Link from "next/link";
import { S_PATH } from "@/components/brand/logo";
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

/** One card of the hand: a pack's photo, or the empty place of a world still to pick. */
export type FanCard = { world: string; photo?: PhotoSource };

/**
 * Three cards held as a hand, the middle one on top. "md" (the choice): each card has a white edge, so the dark
 * photos do not run together (canvas page b7, Maria's pick B, 23.12; on red without the black gap, b9, 25.12).
 */
export function BundleFan({ cards, size = "md" }: { cards: FanCard[]; size?: "sm" | "md" }) {
  return (
    <span className={styles.fan} data-size={size} aria-hidden="true">
      {cards.map((c, i) =>
        c.photo ? (
          <span key={i} className={styles.card}>
            <Photo photo={c.photo} className={styles.cover} sizes="140px" />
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

// the embers rising in the red (canvas page b6, motion 5 "Sädemed", Dim's pick): where each starts across the card,
// how far it drifts sideways, its delay and how long it takes; the ones marked `wide` show only on a wide card
const EMBERS = [
  { x: 4, dx: 10, delay: -0.3, dur: 6 },
  { x: 11, dx: -8, delay: -2.6, dur: 7, wide: true },
  { x: 19, dx: 14, delay: -4.4, dur: 5.5 },
  { x: 27, dx: -6, delay: -1.4, dur: 6.5 },
  { x: 36, dx: 10, delay: -3.6, dur: 6, wide: true },
  { x: 45, dx: -12, delay: -5.2, dur: 7 },
  { x: 54, dx: 8, delay: -0.9, dur: 5.5 },
  { x: 62, dx: -10, delay: -3.0, dur: 6.5, wide: true },
  { x: 71, dx: 12, delay: -1.9, dur: 6 },
  { x: 79, dx: -8, delay: -4.8, dur: 7 },
  { x: 87, dx: 6, delay: -2.2, dur: 5.5, wide: true },
  { x: 95, dx: -10, delay: -0.6, dur: 6.5 },
];

/** The embers themselves: in the store's offer and in the red box on top of the choice. `--rise` on the box says how far they go. */
export function Embers() {
  return EMBERS.map((e, i) => (
    <span
      key={i}
      className={styles.ember}
      data-wide={e.wide ? "" : undefined}
      style={{ left: `${e.x}%`, "--dx": `${e.dx}px`, animationDelay: `${e.delay}s`, animationDuration: `${e.dur}s` } as CSSProperties}
      aria-hidden="true"
    />
  ));
}

/**
 * The store's offer, at the end of its front page (Maria, 21.12): red like a deed card, with small embers rising from
 * its foot (none on a device that asks for less motion). Its big line is the slogan the owner sets in the admin, the
 * title where that is empty. `giftOnly`: this person has every pack of a world, so the offer stays, but only to give
 * (Maria, 30.12: it was gone from her store).
 */
export function BundleBanner({ offer, giftOnly = false, locale, t }: { offer: BundleOffer; giftOnly?: boolean; locale: Locale; t: Dict }) {
  const b = t.store.bundle;
  const hand = offerHand(offer);
  const big = pick(offer.settings.slogan, locale) || pick(offer.settings.title, locale);
  return (
    <section className={styles.banner} aria-labelledby="bundle-title">
      <Embers />
      <BundleFan size="sm" cards={hand.map((p, i) => ({ world: worldName(t, offer.worlds[i].world), photo: packPhoto(p) }))} />
      <div className={styles.bannerText}>
        <span className={styles.bannerKick}>
          <svg viewBox="0 0 104 140" aria-hidden="true">
            <path d={S_PATH} />
          </svg>
          {b.kicker}
        </span>
        <h2 id="bundle-title" className={`sg-title ${styles.bannerTitle}`}>
          {big}
        </h2>
        <p>{pick(offer.settings.text, locale)}</p>
      </div>
      <div className={styles.bannerBuy}>
        <p className={styles.bannerPrice}>
          {formatPrice(offer.settings.priceCents, locale)}
          <span>{b.priceLabel}</span>
        </p>
        {!giftOnly && (
          <Link href={routes.bundle(locale)} className="sg-btn sg-btn--white">
            {b.choose}
          </Link>
        )}
        <Link href={routes.bundleForPresent(locale)} className={`sg-btn ${giftOnly ? "sg-btn--white" : "sg-btn--ghost"}`}>
          <SiteIcon name="gift" size={20} />
          {b.give}
        </Link>
        {giftOnly && <p className={styles.bannerNote}>{b.giftOnly}</p>}
      </div>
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
