import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteIcon } from "@/components/site/icons";
import { getDb } from "@/db/client";
import { paidOrdersOf } from "@/domain/orders";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { DeleteAccount, LanguageChoice, OffersSwitch, SignOutButton } from "./account-client";
import styles from "./account.module.css";
import { deleteAccount, saveLanguage, saveOffers } from "./actions";
import { EmojiText } from "@/components/content/emoji-text";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.profile.title, robots: { index: false } };
}

const DATE_TAG: Record<Locale, string> = { et: "et-EE", en: "en-IE", ru: "ru-RU" };

/** Account: e-mail, the language (saves itself), purchases, sign out, and deleting the account at the very end. */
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

      <section className={styles.group}>
        <div className={styles.kv}>
          <span className={styles.kvHead}>{p.email}</span>
          <span className={styles.email}>{user.email}</span>
        </div>
        <LanguageChoice value={preferred} saved={saved} action={saveLanguage} t={p} />
        <OffersSwitch value={user.offersConsentAt !== null} action={saveOffers} t={p} />
      </section>

      <section aria-labelledby="purchases">
        <h2 id="purchases" className={styles.h}>
          {p.purchases}
        </h2>
        {purchases.length === 0 ? (
          <p className={`sg-muted ${styles.none}`}>
            {p.purchasesEmpty} <Link href={routes.store(locale)}>{t.account.my.toStore}</Link>
          </p>
        ) : (
          <ul className={`${styles.group} ${styles.purchases}`}>
            {purchases.map((o) => (
              <li key={o.id}>
                <Link href={routes.pack(locale, o.packSlug)} className={styles.purchase}>
                  <span className={styles.purchaseBody}>
                    <span className={styles.purchaseTitle}><EmojiText text={pick(o.packTitle, locale)} /></span>
                    <span className={styles.meta}>
                      {o.paidAt ? date.format(o.paidAt) : ""}, {p.reference} {o.reference}
                      {o.discountCode ? `, ${fill(p.withCode, { code: o.discountCode })}` : ""}
                    </span>
                  </span>
                  <span className={styles.amount}>{formatPrice(o.amountCents, locale)}</span>
                  <SiteIcon name="right" size={18} className={styles.chev} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <SignOutButton t={p} home={routes.home(locale)} />

      <section className={styles.dangerZone} aria-labelledby="delete-account">
        <h2 id="delete-account" className={styles.h}>
          {p.deleteTitle}
        </h2>
        <p className={styles.hint}>{p.deleteLead}</p>
        <DeleteAccount action={deleteAccount.bind(null, locale)} t={p} />
      </section>
    </div>
  );
}
