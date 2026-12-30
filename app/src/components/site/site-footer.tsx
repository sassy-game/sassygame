import Link from "next/link";
import { Mark } from "@/components/brand/logo";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import styles from "./site-footer.module.css";

export function SiteFooter({ locale, t }: { locale: Locale; t: Dict["common"] }) {
  return (
    <footer className={styles.footer}>
      <div className={styles.inner}>
        <Mark size={30} />
        <p className={styles.rights}>{t.footer.rights}</p>
        <nav className={styles.links}>
          <Link href={routes.giftCard(locale)}>{t.footer.giftCard}</Link>
          <Link href={routes.legal(locale, "terms")}>{t.footer.terms}</Link>
          <Link href={routes.legal(locale, "privacy")}>{t.footer.privacy}</Link>
          <Link href={routes.legal(locale, "refunds")}>{t.footer.refunds}</Link>
          <Link href={routes.install(locale)}>{t.footer.install}</Link>
          <Link href={routes.withdraw(locale)} className={`sg-btn sg-btn--ghost sg-btn--sm ${styles.withdraw}`}>
            {t.footer.withdraw}
          </Link>
        </nav>
        <p className={styles.copy}>© {new Date().getFullYear()} SASSYGAME · 18+</p>
      </div>
    </footer>
  );
}
