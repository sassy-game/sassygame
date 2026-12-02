import Link from "next/link";
import { PackCard, type PackCardTexts } from "@/components/packs/pack-card";
import { PackItem } from "@/components/packs/pack-item";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import styles from "./store.module.css";

/** Packs: rows on a phone (small deck, title, intensity, price), a grid of PackCards from 640px. */
export function PackGrid({ packs, locale, t, owned }: { packs: Pack[]; locale: Locale; t: PackCardTexts; owned: Set<string> }) {
  return (
    <>
      <ul className={styles.rows}>
        {packs.map((pack) => (
          <li key={pack.id}>
            <PackItem pack={pack} locale={locale} t={t} owned={owned.has(pack.id)} />
          </li>
        ))}
      </ul>
      <ul className={styles.grid}>
        {packs.map((pack) => (
          <li key={pack.id} className={styles.item}>
            <PackCard pack={pack} locale={locale} t={t} owned={owned.has(pack.id)} />
          </li>
        ))}
      </ul>
    </>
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
