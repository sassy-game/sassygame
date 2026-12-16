"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SiteIcon } from "@/components/site/icons";
import { LOCALES, type Locale } from "@/i18n/config";
import styles from "./try.module.css";

// "Proovi läbi" (docs/design/admin-f.md, 7): over a pack that is not live yet, an admin sees that this is a try that
// no one else sees, plays it in any of the site's languages and gets back to editing in one tap. Admin words: Estonian.

const LANG_NAME: Record<Locale, string> = { et: "eesti keeles", en: "inglise keeles", ru: "vene keeles" };

export function TryBar({ locale, editHref }: { locale: Locale; editHref: string }) {
  const path = usePathname();
  const inLocale = (l: Locale) => path.replace(/^\/(et|en|ru)(?=\/|$)/, `/${l}`);
  return (
    <div className={styles.bar} data-try="">
      <div className={styles.inner}>
        <span className={styles.tag}>Proov</span>
        <p className={styles.text}>Poes seda veel pole: ainult sina näed seda. Mängi lõpuni nagu ostja.</p>
        <nav className={styles.langs} aria-label="Proovi keeles">
          {LOCALES.map((l) => (
            <Link key={l} href={inLocale(l)} aria-current={l === locale ? "true" : undefined} aria-label={`Proovi ${LANG_NAME[l]}`} lang={l}>
              {l.toUpperCase()}
            </Link>
          ))}
        </nav>
        <a href={editHref} className={`sg-btn sg-btn--white sg-btn--sm ${styles.back}`}>
          <SiteIcon name="back" size={16} />
          <span className={styles.long}>Tagasi muutma</span>
          <span className={styles.short}>Muuda</span>
        </a>
      </div>
    </div>
  );
}
