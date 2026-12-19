import Link from "next/link";
import { PhotoCard } from "@/components/packs/photo-card";
import { PackTile, priceLabel, type PackTileTexts } from "@/components/packs/pack-tile";
import { packPhoto } from "@/components/photo/photos";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import styles from "./store.module.css";

/** Packs as photo tiles: two columns on a phone, as many as fit from 720px (the store). */
export function PackGrid({
  packs,
  locale,
  t,
  owned,
  showWorld = false,
}: {
  packs: Pack[];
  locale: Locale;
  t: PackTileTexts & Pick<Dict["common"], "intensity">;
  owned: Set<string>;
  showWorld?: boolean;
}) {
  return (
    <ul className={styles.grid}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <PackTile pack={pack} locale={locale} t={t} owned={owned.has(pack.id)} spice={t.intensity} showWorld={showWorld} />
        </li>
      ))}
    </ul>
  );
}

/**
 * Packs as photo cards, one under the other on a phone (a world's page): the pack's title on its photo, the tagline
 * under it, the intensity and the price as chips.
 */
export function PackCards({
  packs,
  locale,
  t,
  owned,
  kicker,
}: {
  packs: Pack[];
  locale: Locale;
  t: Pick<Dict["common"], "price" | "intensity">;
  owned: Set<string>;
  kicker: (pack: Pack) => string;
}) {
  return (
    <ul className={styles.cards}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <PhotoCard
            href={routes.pack(locale, pack.slug)}
            photo={packPhoto(pack)}
            kicker={kicker(pack)}
            title={pick(pack.title, locale)}
            sub={pick(pack.tagline, locale)}
            chips={[t.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5], priceLabel(pack, locale, t.price, owned.has(pack.id))]}
          />
        </li>
      ))}
    </ul>
  );
}

/** An empty state that invites action. */
export function EmptyState({ text, href, cta }: { text: string; href: string; cta: string }) {
  return (
    <div className={`sg-panel ${styles.empty}`}>
      <p>{text}</p>
      <Link href={href} className="sg-btn sg-btn--primary">
        {cta}
      </Link>
    </div>
  );
}
