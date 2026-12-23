import type { Metadata } from "next";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { InstallGuide } from "./install-guide";
import styles from "./install.module.css";
import { SubBar } from "@/components/site/sub-bar";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).landing.install;
  return pageMetadata({ locale, path: routes.install, title: t.title, description: t.lead });
}

export default async function InstallPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = localeOr404((await params).locale);
  const t = getDict(locale).landing.install;
  const benefits = [
    {
      key: "fullscreen",
      ...t.benefits.fullscreen,
      // Corners of a screen opening out.
      icon: <path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4" />,
    },
    {
      key: "oneTap",
      ...t.benefits.oneTap,
      // A finger tapping an app tile.
      icon: (
        <>
          <rect x="4" y="3" width="10" height="10" rx="2.5" />
          <path d="M14 21l-2.6-4.4a1.3 1.3 0 0 1 2.2-1.3l1 1.5V10.5a1.3 1.3 0 0 1 2.6 0v4l2.3.5a1.6 1.6 0 0 1 1.2 1.9L20 21" />
        </>
      ),
    },
  ];

  return (
    <>
    <SubBar back={routes.home(locale)} backLabel={getDict(locale).common.actions.back} label={getDict(locale).common.footer.install} menu={locale} />
    <div className="sg-page">
      <header className={styles.intro}>
        <h1 className={styles.title}>{t.title}</h1>
        <p className="sg-lead">{t.lead}</p>
        <ul className={styles.benefits}>
          {benefits.map((b) => (
            <li key={b.key} className={styles.benefit}>
              <svg className={styles.benefitIcon} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                {b.icon}
              </svg>
              <div>
                <h2 className={styles.benefitTitle}>{b.title}</h2>
                <p className={styles.benefitText}>{b.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </header>
      <InstallGuide t={t} />
    </div>
    </>
  );
}
