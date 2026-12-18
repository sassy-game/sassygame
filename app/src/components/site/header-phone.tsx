"use client";

import Link from "next/link";
import { useState } from "react";
import { WORLDS } from "@/domain/game-kinds";
import { LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { Flag } from "./flag";
import { SiteIcon, Suit } from "./icons";
import { useSwitchLocale } from "./language-switch";
import headerStyles from "./site-header.module.css";
import styles from "./sheet.module.css";
import { Sheet } from "./sheet";

/**
 * The phone header's right side (under 900px): a language button (the language's flag, 18.12) and a menu button, each
 * opening a sheet. The menu holds what the footer holds on a desktop, plus the three worlds and the journal.
 */
export function HeaderPhone({ locale, t }: { locale: Locale; t: Dict["common"] }) {
  const [open, setOpen] = useState<"lang" | "menu" | null>(null);
  const close = () => setOpen(null);
  const change = useSwitchLocale();

  const link = (href: string, label: string, icon?: "book" | "install") => (
    <Link href={href} className={styles.link} onClick={close}>
      {icon && <SiteIcon name={icon} />}
      <span>{label}</span>
      <SiteIcon name="right" size={18} />
    </Link>
  );

  return (
    <div className={headerStyles.phone}>
      <button type="button" className={headerStyles.lang} aria-label={`${t.nav.language}: ${LOCALE_NAMES[locale]}`} onClick={() => setOpen("lang")}>
        <Flag locale={locale} />
        <SiteIcon name="down" size={16} />
      </button>
      <button type="button" className={headerStyles.iconBtn} aria-label={t.nav.menu} onClick={() => setOpen("menu")}>
        <SiteIcon name="menu" />
      </button>

      <Sheet open={open === "lang"} onClose={close} label={t.nav.language}>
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

      <Sheet open={open === "menu"} onClose={close} label={t.nav.menu}>
        <nav aria-label={t.nav.menu} style={{ display: "contents" }}>
          <ul className={styles.worlds}>
            {WORLDS.map((w) => (
              <li key={w}>
                <Link href={routes.world(locale, w)} className={styles.world} data-world={w} onClick={close}>
                  <Suit world={w} />
                  <span className={styles.worldName}>{t.nav[w]}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className={styles.group}>
            {link(routes.journal(locale), t.nav.journal, "book")}
            {link(routes.install(locale), t.footer.install, "install")}
          </div>
          <div className={styles.group}>
            {link(routes.legal(locale, "terms"), t.footer.terms)}
            {link(routes.legal(locale, "privacy"), t.footer.privacy)}
            {link(routes.legal(locale, "refunds"), t.footer.refunds)}
          </div>
        </nav>
        <p className={styles.fine}>
          {t.footer.rights}
          <br />© {new Date().getFullYear()} SASSYGAME · 18+
        </p>
      </Sheet>
    </div>
  );
}
