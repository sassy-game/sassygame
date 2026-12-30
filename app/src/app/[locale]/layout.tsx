import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { fontVars } from "../fonts";
import { siteOpenGraph } from "@/components/content/metadata";
import { FLAME_INTRO_SCRIPT, FlameIntro } from "@/components/brand/flame-intro";
import { AgeGate } from "@/components/site/age-gate";
import { getDb } from "@/db/client";
import { sitePhotosOrDefault } from "@/domain/site-photos";
import { ServiceWorker } from "@/components/site/service-worker";
import { SiteFooter } from "@/components/site/site-footer";
import { ReviewComments } from "@/components/site/review-comments";
import { SiteHeader } from "@/components/site/site-header";
import { TabBar } from "@/components/site/tab-bar";
import { isLocale, LOCALES } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { reviewCommentsOn } from "@/server/design-feedback";
import { serverEnv } from "@/server/env";
import { ageConfirmed, currentUser } from "@/server/session";

export function generateStaticParams() {
  return LOCALES.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale);
  return {
    metadataBase: new URL(serverEnv().SITE_URL),
    title: { default: "SASSYGAME", template: "%s · SASSYGAME" },
    description: t.landing.meta.description,
    // Link previews: every page shows at least its title, its description and the share picture.
    openGraph: siteOpenGraph(locale),
    // the name a phone offers for the home screen, in small letters as in the logo (Maria, 30.12); also in manifest.ts
    applicationName: "sassygame",
    // "default": the page starts under an iPhone's status bar, which takes the page's black. "black-translucent" lets the
    // page run under it, and iOS 26 then blurs the top of the page (.sg-top-edge in globals.css). An iPhone reads this
    // only when the app is added to the home screen.
    appleWebApp: { capable: true, title: "sassygame", statusBarStyle: "default" },
    icons: {
      icon: [{ url: "/icons/icon.svg", type: "image/svg+xml" }, { url: "/icons/favicon-48.png", sizes: "48x48" }],
      apple: "/icons/apple-touch-icon.png",
    },
    // Until launch the site stays out of search engines (staging on sassygame.diipsolutions.eu).
    robots: process.env.SITE_INDEX === "1" ? undefined : { index: false, follow: false },
    alternates: { languages: Object.fromEntries(LOCALES.map((l) => [l, `/${l}`])) },
  };
}

export const viewport: Viewport = {
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = getDict(locale);
  const [user, adult] = await Promise.all([currentUser(), ageConfirmed()]);
  // the welcome photo is read only for a visitor who still sees the age question
  const welcome = adult ? null : (await sitePhotosOrDefault(getDb())).welcome;

  return (
    // suppressHydrationWarning: the intro's script marks <html> before React takes over (data-intro)
    <html lang={locale} className={fontVars} suppressHydrationWarning>
      <body>
        {/* the flame intro, once per visit; not while the age question is up (the question shows the flame itself). The
            script element is always there, so answering the question changes only its text (a new one would not run). */}
        <script dangerouslySetInnerHTML={{ __html: adult ? FLAME_INTRO_SCRIPT : "" }} />
        <div className="sg-top-edge" aria-hidden="true" />
        <SiteHeader locale={locale} t={t.common} signedIn={!!user} />
        <main className="sg-main">{children}</main>
        <SiteFooter locale={locale} t={t.common} />
        <TabBar
          locale={locale}
          signedIn={!!user}
          t={{ home: t.common.nav.home, store: t.common.nav.store, myGames: t.common.nav.myGames, account: t.common.nav.account, signIn: t.common.nav.signIn }}
        />
        {welcome && <AgeGate t={t.common.ageGate} photo={welcome} />}
        {adult && <FlameIntro />}
        <ServiceWorker />
        {reviewCommentsOn(serverEnv()) && <ReviewComments area="site" />}
      </body>
    </html>
  );
}
