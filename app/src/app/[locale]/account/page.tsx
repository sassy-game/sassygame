import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { paidOrdersOf } from "@/domain/orders";
import { isLocale, LOCALE_NAMES, LOCALES, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { DeleteAccount, SignOutButton } from "./account-client";
import styles from "./account.module.css";
import { deleteAccount, saveLanguage } from "./actions";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.profile.title, robots: { index: false } };
}

const DATE_TAG: Record<Locale, string> = { et: "et-EE", en: "en-IE", ru: "ru-RU" };

export default async function AccountPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ saved?: string }> }) {
  const locale = await pageLocale(params);
  const saved = (await searchParams).saved === "1";
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.account(locale)));
  const purchases = await paidOrdersOf(getDb(), user.id);
  const t = getDict(locale);
  const p = t.account.profile;
  const date = new Intl.DateTimeFormat(DATE_TAG[locale], { dateStyle: "medium" });
  const preferred = isLocale(user.locale) ? user.locale : locale;

  return (
    <div className={`sg-narrow ${styles.page}`}>
      <h1>{p.title}</h1>

      <section className="sg-panel" aria-label={p.email}>
        <span className={styles.label}>{p.email}</span>
        <p className={styles.email}>{user.email}</p>
      </section>

      <section className="sg-panel">
        <form action={saveLanguage}>
          <label htmlFor="locale" className={styles.label}>
            {p.language}
          </label>
          <div className={styles.langRow}>
            <select id="locale" name="locale" className="sg-select" defaultValue={preferred}>
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_NAMES[l]}
                </option>
              ))}
            </select>
            <button className="sg-btn sg-btn--quiet">{p.save}</button>
          </div>
          {saved ? (
            <p className={styles.saved} role="status">
              {p.saved}
            </p>
          ) : (
            <p className={styles.hint}>{p.languageHint}</p>
          )}
        </form>
      </section>

      <section className="sg-panel" aria-labelledby="purchases">
        <h2 id="purchases">{p.purchases}</h2>
        {purchases.length === 0 ? (
          <p className={`sg-muted ${styles.none}`}>
            {p.purchasesEmpty} <Link href={routes.store(locale)}>{t.account.my.toStore}</Link>
          </p>
        ) : (
          <ul className={styles.purchases}>
            {purchases.map((o) => (
              <li key={o.id} className={styles.purchase}>
                <span>
                  <Link href={routes.pack(locale, o.packSlug)}>{pick(o.packTitle, locale)}</Link>
                  <span className={styles.meta}>
                    {o.paidAt ? date.format(o.paidAt) : ""} · {p.reference} {o.reference}
                    {o.discountCode ? ` · ${fill(p.withCode, { code: o.discountCode })}` : ""}
                  </span>
                </span>
                <span className={styles.amount}>{formatPrice(o.amountCents, locale)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SignOutButton t={p} home={routes.home(locale)} />

      <section className="sg-panel" aria-labelledby="delete-account">
        <h2 id="delete-account">{p.deleteTitle}</h2>
        <p className="sg-muted">{p.deleteLead}</p>
        <DeleteAccount action={deleteAccount.bind(null, locale)} t={p} />
      </section>
    </div>
  );
}
