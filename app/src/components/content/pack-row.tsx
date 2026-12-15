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
}: {
  packs: Pack[];
  locale: Locale;
  t: PackTileTexts;
  owned?: Set<string>;
  /** Where a tile leads; the pack page by default. */
  href?: (pack: Pack) => string;
}) {
  return (
    <ul className={styles.row}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <PackTile pack={pack} locale={locale} t={t} owned={owned?.has(pack.id)} href={href?.(pack)} />
        </li>
      ))}
    </ul>
  );
}
