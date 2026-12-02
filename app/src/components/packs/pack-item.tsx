import Link from "next/link";
import { Suit, SiteIcon } from "@/components/site/icons";
import type { Pack } from "@/domain/packs";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import type { PackCardTexts } from "./pack-card";
import styles from "./pack-item.module.css";

/** A small deck: the pack as three stacked cards, its suit on the top one. */
export function MiniDeck({ pack }: { pack: Pick<Pack, "kind" | "accent"> }) {
  return (
    <span className={styles.mini} aria-hidden="true">
      <i />
      <i />
      <b>
        <Suit world={WORLD_OF_KIND[pack.kind]} size={16} />
      </b>
    </span>
  );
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
 * A pack as a row (phone lists: store, world pages, My games): small deck, title, tagline, intensity and, on the right,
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
  t: PackCardTexts;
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
      data-world={WORLD_OF_KIND[pack.kind]}
      style={pack.accent ? ({ "--accent": pack.accent } as React.CSSProperties) : undefined}
    >
      <MiniDeck pack={pack} />
      <span className={styles.body}>
        <span className={styles.title}>{pick(pack.title, locale)}</span>
        {sub ? (
          <span className={styles.sub}>{sub}</span>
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
