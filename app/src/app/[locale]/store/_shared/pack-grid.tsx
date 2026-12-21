import Link from "next/link";
import { PackTile, type PackTileTexts } from "@/components/packs/pack-tile";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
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
