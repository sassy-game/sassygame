"use client";

import Link from "next/link";
import { useState } from "react";
import { WORLDS } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { SiteIcon, Suit } from "./icons";
import { Sheet } from "./sheet";
import styles from "./sheet.module.css";

/**
 * The menu button and its sheet, on a phone and a tablet (under 900px): in the site header, and at the end of the bar
 * with the back arrow (<SubBar>), so every page has it in the same corner (Maria, 23.12). The menu holds what the footer
 * holds on a desktop, plus the three worlds and the blog. `className` styles the button.
 */
export function SiteMenu({ locale, t, className }: { locale: Locale; t: Dict["common"]; className: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const link = (href: string, label: string, icon?: "book" | "gift" | "install") => (
    <Link href={href} className={styles.link} onClick={close}>
      {icon && <SiteIcon name={icon} />}
      <span>{label}</span>
      <SiteIcon name="right" size={18} />
    </Link>
  );

  return (
    <>
      <button type="button" className={className} aria-label={t.nav.menu} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <SiteIcon name="menu" />
      </button>

      <Sheet open={open} onClose={close} label={t.nav.menu}>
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
            {link(routes.giftCard(locale), t.footer.giftCard, "gift")}
            {link(routes.install(locale), t.footer.install, "install")}
          </div>
          <div className={styles.group}>
            {link(routes.legal(locale, "terms"), t.footer.terms)}
            {link(routes.legal(locale, "privacy"), t.footer.privacy)}
            {link(routes.legal(locale, "refunds"), t.footer.refunds)}
          </div>
          {/* the law wants this one to stand out from the rest (VÕS § 56⁴) */}
          <Link href={routes.withdraw(locale)} className="sg-btn sg-btn--ghost sg-btn--block" onClick={close}>
            {t.footer.withdraw}
          </Link>
        </nav>
        <p className={styles.fine}>
          {t.footer.rights}
          <br />© {new Date().getFullYear()} SASSYGAME · 18+
        </p>
      </Sheet>
    </>
  );
}
