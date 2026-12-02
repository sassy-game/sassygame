import Link from "next/link";
import { SiteIcon } from "./icons";
import styles from "./sub-bar.module.css";

/**
 * A sub-page's phone top bar (pack, article, checkout, legal, install): a back arrow, a short label in the middle and
 * an optional action on the right. Under 900px it takes the place of the site header; from 900px it is not shown.
 * Put it before the page's .sg-page wrapper, so it spans the screen.
 */
export function SubBar({ back, backLabel, label, end }: { back: string; backLabel: string; label?: React.ReactNode; end?: React.ReactNode }) {
  return (
    <div className={styles.bar} data-subbar="">
      <Link href={back} className={styles.btn} aria-label={backLabel}>
        <SiteIcon name="back" />
      </Link>
      <span className={styles.mid}>{label}</span>
      {end ?? <span className={styles.spacer} aria-hidden="true" />}
    </div>
  );
}

export const subBarStyles = styles;
