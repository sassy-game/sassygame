"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Locale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import styles from "./tab-bar.module.css";

type Labels = { home: string; store: string; myGames: string; account: string; signIn: string };

const icons = {
  home: "M4 11 12 4l8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1z",
  store: "M3 7a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM14 6.5l4.5 1.2a2 2 0 0 1 1.4 2.4l-2.6 9.6a2 2 0 0 1-2.4 1.4l-1.2-.3",
  my: "M6 4h12v16l-6-4-6 4z",
  account: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6",
};

/** Pages that keep the bottom edge for themselves: the pack page (its buy bar), checkout, the players and the bundle's choice. */
const OWN_BOTTOM = /^\/[a-z]{2}\/((packs|checkout|play)\/|store\/bundle(\/|$))/;

/**
 * The phone's bottom navigation (hidden from 900px, where the header has the links). Signed out, the fourth tab is
 * "Sign in": the header has no room for that button on a phone.
 */
export function TabBar({ locale, t, signedIn }: { locale: Locale; t: Labels; signedIn: boolean }) {
  const pathname = usePathname();
  if (OWN_BOTTOM.test(pathname)) return null;
  const items = [
    { href: routes.home(locale), label: t.home, icon: icons.home, exact: true },
    { href: routes.store(locale), label: t.store, icon: icons.store },
    { href: routes.my(locale), label: t.myGames, icon: icons.my },
    signedIn
      ? { href: routes.account(locale), label: t.account, icon: icons.account }
      : { href: routes.login(locale), label: t.signIn, icon: icons.account },
  ];
  return (
    <>
      {/* keeps the end of the page clear of the bar */}
      <div className={styles.spacer} aria-hidden="true" />
      <nav className={styles.bar} aria-label="Menu">
        {items.map((item) => {
          const active = item.exact ? pathname === item.href : pathname.startsWith(item.href);
          return (
            <Link key={item.href} href={item.href} className={styles.item} aria-current={active ? "page" : undefined}>
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <path d={item.icon} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
              </svg>
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </>
  );
}
