import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { SiteIcon } from "@/components/site/icons";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import styles from "./gift-card.module.css";

/** The gift card's picture (canvas "E-mails", 23.12): the red lit from inside, the logo, the amount, what it is. */
export function GiftCardPicture({ amount, label }: { amount: string; label: string }) {
  return (
    <div className={styles.card} role="img" aria-label={`${label}, ${amount}`}>
      <span className={styles.logo}>
        <Logo size={16} />
      </span>
      <span className={styles.amount}>{amount}</span>
      <span className={styles.label}>{label}</span>
    </div>
  );
}

/** The store's way to the gift card: one quiet row under the bundle. */
export function GiftCardRow({ locale, t }: { locale: Locale; t: Dict["store"]["gift"] }) {
  return (
    <Link href={routes.giftCard(locale)} className={styles.row}>
      <span className={styles.mini} aria-hidden="true">
        <SiteIcon name="gift" size={26} />
      </span>
      <span className={styles.rowText}>
        <span className={styles.rowTitle}>{t.card}</span>
        <span className={styles.rowLead}>{t.row}</span>
      </span>
      <SiteIcon name="right" size={20} className={styles.chev} />
    </Link>
  );
}
