"use client";

import { useState } from "react";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { Flag } from "./flag";
import { SiteIcon } from "./icons";
import { useSwitchLocale } from "./language-switch";
import headerStyles from "./site-header.module.css";
import styles from "./sheet.module.css";
import { Sheet } from "./sheet";
import { SiteMenu } from "./site-menu";

/**
 * The phone header's right side (under 900px): a language button (the language's flag, 18.12) and the menu button, each
 * opening a sheet.
 */
export function HeaderPhone({ locale, t }: { locale: Locale; t: Dict["common"] }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  const change = useSwitchLocale();

  return (
    <div className={headerStyles.phone}>
      <button type="button" className={headerStyles.lang} aria-label={`${t.nav.language}: ${LOCALE_NAMES[locale]}`} onClick={() => setOpen(true)}>
        <Flag locale={locale} />
        <SiteIcon name="down" size={16} />
      </button>
      <SiteMenu locale={locale} t={t} className={headerStyles.iconBtn} />

      <Sheet open={open} onClose={close} label={t.nav.language}>
        <h2 className={styles.title}>{t.nav.language}</h2>
        <div className={styles.group} role="radiogroup" aria-label={t.nav.language}>
          {LOCALES.map((l) => (
            <button
              key={l}
              type="button"
              role="radio"
              aria-checked={l === locale}
              lang={l}
              className={styles.option}
              onClick={() => {
                close();
                if (l !== locale) change(l);
              }}
            >
              <span className={styles.optionName}>
                <Flag locale={l} size={26} />
                <span>
                  {LOCALE_NAMES[l]}
                  {l !== locale && <small lang={locale}>{t.nav.languages[l]}</small>}
                </span>
              </span>
              <span className={styles.radio} aria-hidden="true" />
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
