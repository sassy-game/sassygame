import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { EmojiText } from "@/components/content/emoji-text";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SubBar } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { bundleOffer, bundleTotals, resolvePicks } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { paymentMethods } from "@/server/payments";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "../checkout.module.css";
import { bundlePayAction } from "./actions";
import { CheckoutForm } from "../checkout-form";
import { plainCheckout } from "../state";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.checkout.title, robots: { index: false } };
}

type Search = Record<string, string | string[] | undefined>;

/** Paying for the bundle: the three picked packs in one panel, what they cost separately, and the bundle's one price. */
export default async function BundleCheckoutPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const q = await searchParams;
  const picks: Record<string, string> = {};
  for (const w of WORLDS) if (typeof q[w] === "string") picks[w] = q[w];
  const here = routes.bundleCheckout(locale, picks);

  const user = await currentUser();
  if (!user) redirect(routes.login(locale, here));
  const db = getDb();
  const offer = await bundleOffer(db, user.id);
  const packs = resolvePicks(offer, Object.values(picks));
  if (!packs) redirect(routes.bundle(locale));

  const t = getDict(locale);
  const c = t.store.checkout;
  const b = t.store.bundle;
  const totals = bundleTotals(offer.settings.priceCents, packs);
  const title = pick(offer.settings.title, locale);
  const methods = await paymentMethods();

  return (
    <>
      <SubBar back={routes.bundle(locale)} backLabel={t.common.actions.back} label={c.title} />
      <div className={`sg-narrow ${styles.page}`}>
        <h1>{c.title}</h1>
        <p className="sg-muted">{b.checkoutLead}</p>

        <section className={`sg-panel ${styles.bundle}`} aria-label={b.yourThree}>
          <ul className={styles.bundleList}>
            {packs.map((p) => (
              <li key={p.id} className={styles.bundleRow}>
                <Photo photo={packPhoto(p)} className={styles.thumb} sizes="46px" />
                <span className={styles.bundleName}>
                  <span className={styles.packTitle}>
                    <EmojiText text={pick(p.title, locale)} />
                  </span>
                  <span className={styles.packTagline}>{t.common.worlds[WORLD_OF_KIND[p.kind]].title}</span>
                </span>
                <span className={styles.bundlePrice}>{formatPrice(p.priceCents, locale)}</span>
              </li>
            ))}
          </ul>
          <dl className={styles.summary}>
            {totals.savedCents > 0 && (
              <div className={styles.row}>
                <dt>{b.separateTotal}</dt>
                <dd>
                  <s>{formatPrice(totals.separateCents, locale)}</s>
                </dd>
              </div>
            )}
            <div className={`${styles.row} ${styles.total}`}>
              <dt>{title}</dt>
              <dd>{formatPrice(totals.priceCents, locale)}</dd>
            </div>
          </dl>
        </section>

        {!methods.length && <p className="sg-note">{c.errors.notAvailable}</p>}
        <CheckoutForm action={bundlePayAction.bind(null, locale, packs.map((p) => p.slug))} initial={plainCheckout(totals.priceCents)} locale={locale} t={c} methods={methods} bundle />

        <p className={styles.fine}>
          {fill(c.buyingAs, { email: user.email })}{" "}
          <Link href={routes.legal(locale, "refunds")}>{t.common.footer.refunds}</Link>
        </p>
      </div>
    </>
  );
}
