import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { LanguageSwitch } from "./language-switch";
import styles from "./site-header.module.css";

export function SiteHeader({ locale, t, signedIn }: { locale: Locale; t: Dict["common"]; signedIn: boolean }) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href={routes.home(locale)} className={styles.brand} aria-label={t.brand}>
          <Logo size={26} />
        </Link>
        <nav className={styles.nav} aria-label={t.nav.menu}>
          <Link href={routes.world(locale, "questions")} data-world="questions">{t.nav.questions}</Link>
          <Link href={routes.world(locale, "games")} data-world="games">{t.nav.games}</Link>
          <Link href={routes.world(locale, "room")} data-world="room">{t.nav.room}</Link>
          <Link href={routes.journal(locale)}>{t.nav.journal}</Link>
          <Link href={routes.store(locale)}>{t.nav.store}</Link>
        </nav>
        <div className={styles.end}>
          <LanguageSwitch locale={locale} label={t.nav.language} />
          {signedIn ? (
            <Link href={routes.my(locale)} className={`sg-btn sg-btn--quiet ${styles.desktopOnly}`}>
              {t.nav.myGames}
            </Link>
          ) : (
            // under 900px "Sign in" is the tab bar's fourth tab, so the header fits a 320px phone
            <Link href={routes.login(locale)} className={`sg-btn sg-btn--ghost ${styles.desktopOnly}`}>
              {t.nav.signIn}
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
