import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { Body } from "@/components/content/body";
import { formatDate } from "@/components/content/format";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { bodySummary } from "@/components/content/parse-body";
import prose from "@/components/content/prose.module.css";
import styles from "@/components/content/legal.module.css";
import { getDb } from "@/db/client";
import { getLegalPage, isLegalKey, LEGAL_KEYS, type LegalKey } from "@/domain/pages";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { SubBar } from "@/components/site/sub-bar";
import { EmojiText } from "@/components/content/emoji-text";

type Params = Promise<{ locale: string; key: string }>;

/** Only terms, privacy and refunds exist; any other key is a 404 without a database read. */
const loadPage = cache((key: string) => (isLegalKey(key) ? getLegalPage(getDb(), key) : Promise.resolve(null)));

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale: raw, key } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const page = await loadPage(key);
  if (!page) return {};
  return pageMetadata({
    locale,
    path: (l) => routes.legal(l, key as LegalKey),
    title: pick(page.title, locale),
    description: bodySummary(pick(page.body, locale)),
  });
}

export default async function LegalPage({ params }: { params: Params }) {
  const { locale: raw, key } = await params;
  const locale = localeOr404(raw);
  const page = await loadPage(key);
  if (!page) notFound();

  const dict = getDict(locale);
  const t = dict.journal.legal;
  const names: Record<LegalKey, string> = { terms: dict.common.footer.terms, privacy: dict.common.footer.privacy, refunds: dict.common.footer.refunds };

  return (
    <>
    <SubBar back={routes.home(locale)} backLabel={dict.common.actions.back} label={names[key as LegalKey]} menu={locale} />
    <div className="sg-page">
      <article className={styles.page}>
        <header className={styles.header}>
          <h1 className={styles.title}><EmojiText text={pick(page.title, locale)} /></h1>
          <p className={styles.meta}>
            <span className="sg-chip">{fill(t.version, { n: page.version })}</span>
            <span>{fill(t.updated, { date: formatDate(page.updatedAt, locale) })}</span>
          </p>
        </header>
        <Body className={prose.prose} text={pick(page.body, locale)} />
        <nav className={styles.other} aria-label={t.other}>
          <p className={styles.otherTitle}>{t.other}</p>
          <ul>
            {LEGAL_KEYS.filter((k) => k !== key).map((k) => (
              <li key={k}>
                <Link href={routes.legal(locale, k)}>{names[k]}</Link>
              </li>
            ))}
          </ul>
        </nav>
      </article>
    </div>
    </>
  );
}
