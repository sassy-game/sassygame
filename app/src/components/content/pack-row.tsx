import Link from "next/link";
import { PackCard, type PackCardTexts } from "@/components/packs/pack-card";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import styles from "./pack-row.module.css";

/** A section heading with an optional lead and a link on the right ("See all"). */
export function SectionHead({ id, title, lead, link }: { id: string; title: string; lead?: string; link?: { href: string; label: string } }) {
  return (
    <div className={styles.head}>
      <div>
        <h2 id={id}>{title}</h2>
        {lead && <p className={styles.lead}>{lead}</p>}
      </div>
      {link && (
        <Link className={styles.link} href={link.href}>
          {link.label}
          <span aria-hidden="true"> →</span>
        </Link>
      )}
    </div>
  );
}

/** Pack cards: a swipeable row on phones (a hand of cards), a grid from 720px. */
export function PackRow({
  packs,
  locale,
  t,
  owned,
  href,
}: {
  packs: Pack[];
  locale: Locale;
  t: PackCardTexts;
  owned?: Set<string>;
  /** Where a card leads; the pack page by default. */
  href?: (pack: Pack) => string;
}) {
  return (
    <ul className={styles.row}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <PackCard pack={pack} locale={locale} t={t} owned={owned?.has(pack.id)} href={href?.(pack)} />
        </li>
      ))}
    </ul>
  );
}
