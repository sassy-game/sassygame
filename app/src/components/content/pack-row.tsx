import Link from "next/link";
import { PackTile, type PackTileTexts } from "@/components/packs/pack-tile";
import { SiteIcon } from "@/components/site/icons";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import styles from "./pack-row.module.css";

/** A section heading with an optional lead and a link on the right ("See all"). */
export function SectionHead({ id, title, lead, link }: { id: string; title: string; lead?: string; link?: { href: string; label: string } }) {
  return (
    <div className={styles.head}>
      <div>
        <h2 id={id} className={styles.title}>
          {title}
        </h2>
        {lead && <p className={styles.lead}>{lead}</p>}
      </div>
      {link && (
        <Link className={styles.link} href={link.href}>
          {link.label}
          <SiteIcon name="arrow" size={18} />
        </Link>
      )}
    </div>
  );
}

/** Pack tiles: a row that scrolls sideways on phones, a grid from 720px. */
export function PackRow({
  packs,
  locale,
  t,
  owned,
  href,
  even,
}: {
  packs: Pack[];
  locale: Locale;
  t: PackTileTexts;
  owned?: Set<string>;
  /** Where a tile leads; the pack page by default. */
  href?: (pack: Pack) => string;
  /** Whole rows only on a wider screen, so no tile is left alone on a row: rows of three on a tablet, one row of up to six from 1000px. */
  even?: boolean;
}) {
  return (
    <ul className={even ? `${styles.row} ${styles.even}` : styles.row} style={even ? ({ "--n": Math.min(packs.length, 6) } as React.CSSProperties) : undefined}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <PackTile pack={pack} locale={locale} t={t} owned={owned?.has(pack.id)} href={href?.(pack)} />
        </li>
      ))}
    </ul>
  );
}
