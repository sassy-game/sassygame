import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { HeaderPhone } from "./header-phone";
import { LanguageSwitch } from "./language-switch";
import styles from "./site-header.module.css";

/**
 * The top bar. From 900px: logo, the worlds and pages, the language picker (a flag), Sign in or My games. On a phone: logo, a
 * language button and a menu button (Sign in is the tab bar's fourth tab), so it fits a 320px screen in every language.
 * A page with its own phone top bar (<SubBar>: back arrow and a short label) hides this one under 900px.
 */
export function SiteHeader({ locale, t, signedIn }: { locale: Locale; t: Dict["common"]; signedIn: boolean }) {
  return (
    <header className={styles.header}>
      <div className={styles.inner}>
        <Link href={routes.home(locale)} className={styles.brand} aria-label={t.brand} data-intro-target="">
          <Logo size={23} />
        </Link>
        <nav className={styles.nav} aria-label={t.nav.menu}>
          <Link href={routes.world(locale, "questions")} data-world="questions">{t.nav.questions}</Link>
          <Link href={routes.world(locale, "games")} data-world="games">{t.nav.games}</Link>
          <Link href={routes.world(locale, "room")} data-world="room">{t.nav.room}</Link>
          <Link href={routes.journal(locale)}>{t.nav.journal}</Link>
          <Link href={routes.store(locale)}>{t.nav.store}</Link>
        </nav>
        <div className={`${styles.end} ${styles.desktopOnly}`}>
          <LanguageSwitch locale={locale} label={t.nav.language} />
          {signedIn ? (
            <Link href={routes.my(locale)} className="sg-btn sg-btn--quiet">
              {t.nav.myGames}
            </Link>
          ) : (
            <Link href={routes.login(locale)} className="sg-btn sg-btn--ghost">
              {t.nav.signIn}
            </Link>
          )}
        </div>
        <HeaderPhone locale={locale} t={t} />
      </div>
    </header>
  );
}
