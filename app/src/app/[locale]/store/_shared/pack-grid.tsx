import Link from "next/link";
import { PackCard, type PackCardTexts } from "@/components/packs/pack-card";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import styles from "./store.module.css";

/** A grid of PackCards. `below` adds something under a card (My games: a Continue link). */
export function PackGrid({
  packs,
  locale,
  t,
  owned,
  below,
}: {
  packs: Pack[];
  locale: Locale;
  t: PackCardTexts;
  owned: Set<string>;
  below?: (pack: Pack) => React.ReactNode;
}) {
  return (
    <ul className={styles.grid}>
      {packs.map((pack) => (
        <li key={pack.id} className={styles.item}>
          <PackCard pack={pack} locale={locale} t={t} owned={owned.has(pack.id)} />
          {below?.(pack)}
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
