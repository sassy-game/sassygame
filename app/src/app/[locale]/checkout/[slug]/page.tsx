import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { getPackBySlug, ownedPackIds } from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { paymentProvider } from "@/server/payments";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "../checkout.module.css";
import { checkoutAction } from "./actions";
import { CheckoutForm } from "./checkout-form";
import type { CheckoutState } from "./state";
import { SubBar } from "@/components/site/sub-bar";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { EmojiText } from "@/components/content/emoji-text";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.checkout.title, robots: { index: false } };
}

export default async function CheckoutPage({ params }: { params: Promise<{ locale: string; slug: string }> }) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.checkout(locale, slug)));
  const db = getDb();
  const pack = await getPackBySlug(db, slug);
  if (!pack) notFound();
  if ((await ownedPackIds(db, user.id)).has(pack.id)) redirect(routes.pack(locale, pack.slug));

  const t = getDict(locale);
  const c = t.store.checkout;
  const world = WORLD_OF_KIND[pack.kind];
  const unavailable = pack.priceCents > 0 && !paymentProvider();
  const initial: CheckoutState = { code: "", applied: null, priceCents: pack.priceCents, discountCents: 0, totalCents: pack.priceCents, error: null };

  return (
    <>
    <SubBar back={routes.pack(locale, pack.slug)} backLabel={t.common.actions.back} label={c.title} />
    <div className={`sg-narrow ${styles.page}`} data-world={world}>
      <h1>{c.title}</h1>
      <p className="sg-muted">{c.lead}</p>

      <Link href={routes.pack(locale, pack.slug)} className={`sg-panel ${styles.pack}`}>
        <Photo photo={packPhoto(pack)} className={styles.thumb} sizes="60px" />
        <span>
          <span className={styles.packTitle}><EmojiText text={pick(pack.title, locale)} /></span>
          <span className={styles.packTagline}>
            {pick(pack.tagline, locale)}
          </span>
        </span>
      </Link>

      {unavailable && <p className="sg-note">{c.errors.notAvailable}</p>}
      <CheckoutForm action={checkoutAction.bind(null, locale, pack.slug)} initial={initial} locale={locale} t={c} />

      <p className={styles.fine}>
        {fill(c.buyingAs, { email: user.email })}{" "}
        <Link href={routes.legal(locale, "refunds")}>{t.common.footer.refunds}</Link>
      </p>
    </div>
    </>
  );
}
