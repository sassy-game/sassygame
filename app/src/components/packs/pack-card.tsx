import Link from "next/link";
import type { Pack } from "@/domain/packs";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import styles from "./pack-card.module.css";

export type PackCardTexts = Pick<Dict["common"], "price" | "intensity">;

/**
 * A pack as a playing card (lists on home, world pages, store, my games). The pack's own accent colour, else its world's.
 * `owned`: shows "Yours" instead of the price.
 */
export function PackCard({ pack, locale, t, owned = false, href }: { pack: Pack; locale: Locale; t: PackCardTexts; owned?: boolean; href?: string }) {
  const world = WORLD_OF_KIND[pack.kind];
  const price = owned ? t.price.owned : pack.priceCents === 0 ? t.price.free : formatPrice(pack.priceCents, locale);
  const level = t.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5];
  return (
    <Link
      href={href ?? routes.pack(locale, pack.slug)}
      className={`sg-card ${styles.card}`}
      data-world={world}
      style={pack.accent ? ({ "--accent": pack.accent } as React.CSSProperties) : undefined}
    >
      <span className={styles.top}>
        <span className="sg-chip sg-chip--accent">{price}</span>
      </span>
      <span className={styles.body}>
        <span className={styles.title}>{pick(pack.title, locale)}</span>
        <span className={styles.tagline}>{pick(pack.tagline, locale)}</span>
        <span className={styles.meta} aria-label={`${t.intensity.label}: ${level}`}>
          <span className={styles.dots} aria-hidden="true">
            {[1, 2, 3, 4, 5].map((i) => (
              <i key={i} data-on={i <= pack.intensity ? "" : undefined} />
            ))}
          </span>
          {level}
        </span>
      </span>
    </Link>
  );
}
