import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { SiteIcon } from "./icons";
import { SiteMenu } from "./site-menu";
import styles from "./sub-bar.module.css";

/**
 * A sub-page's phone top bar (a world, a pack, an article, the bundle, checkout, legal, install): a back arrow, a short
 * label in the middle and, on the right, an optional action and the site's menu. Under 900px it takes the place of the
 * site header; from 900px it is not shown. Put it before the page's .sg-page wrapper, so it spans the screen.
 * `menu`: the page's language, which puts the menu button in; checkout leaves it out, so nothing leads away from paying.
 * `overlay`: the page starts with a full-bleed photo, which runs up under the bar; the buttons are glass and the label
 * is left out (the photo's title says it).
 * `clear`: the page starts with a colour that runs up under the bar (the bundle's red): the bar is see-through until the
 * page's <UnderBar phone> scrolls up to it, then the usual one.
 */
export function SubBar({
  back,
  backLabel,
  label,
  end,
  menu,
  overlay = false,
  clear = false,
}: {
  back: string;
  backLabel: string;
  label?: React.ReactNode;
  end?: React.ReactNode;
  menu?: Locale;
  overlay?: boolean;
  clear?: boolean;
}) {
  return (
    <div className={styles.bar} data-subbar="" data-overlay={overlay ? "" : undefined} data-clear={clear ? "" : undefined}>
      <Link href={back} className={styles.btn} aria-label={backLabel}>
        <SiteIcon name="back" />
      </Link>
      <span className={styles.mid}>{label}</span>
      {end}
      {menu ? <SiteMenu locale={menu} t={getDict(menu).common} className={styles.btn} /> : null}
      {!end && !menu ? <span className={styles.spacer} aria-hidden="true" /> : null}
    </div>
  );
}

export const subBarStyles = styles;
