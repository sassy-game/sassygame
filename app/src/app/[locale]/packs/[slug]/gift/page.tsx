import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { packPhoto } from "@/components/photo/photos";
import { SubBar } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { getPackBySlug } from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { paymentMethods } from "@/server/payments";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { presentPayAction } from "../../../gift/_shared/actions";
import { presentFormSetup } from "../../../gift/_shared/form-setup";
import { PresentForm } from "../../../gift/_shared/present-form";
import { PresentPack } from "../../../gift/_shared/present-pack";
import styles from "../../../gift/_shared/present.module.css";

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.present.titleOne, robots: { index: false } };
}

/** Giving one game to someone (canvas page b9). Anyone sees the form; signing in comes only before paying. */
export default async function GivePackPage({ params }: { params: Params }) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const db = getDb();
  const pack = await getPackBySlug(db, slug);
  if (!pack) notFound();
  if (pack.priceCents <= 0) redirect(routes.pack(locale, pack.slug));
  const t = getDict(locale);
  const p = t.store.present;
  const [setup, user, methods] = await Promise.all([presentFormSetup(db, locale, t.store), currentUser(), paymentMethods()]);
  return (
    <>
      <SubBar back={routes.pack(locale, pack.slug)} backLabel={t.common.actions.back} label={p.bar} />
      <div className={`sg-narrow sg-glow ${styles.page}`}>
        <h1>{p.titleOne}</h1>
        <PresentPack photos={[packPhoto(pack)]} title={pick(pack.title, locale)} sub={pick(pack.tagline, locale)} price={formatPrice(pack.priceCents, locale)} />
        {!methods.length && <p className="sg-note">{t.store.checkout.errors.notAvailable}</p>}
        <PresentForm action={presentPayAction.bind(null, locale, { slug: pack.slug })} priceCents={pack.priceCents} methods={methods} {...setup} />
        <p className={styles.fine}>
          {p.fineOne}
          {user ? null : ` ${t.store.gift.signIn}`} <Link href={routes.legal(locale, "refunds")}>{t.common.footer.refunds}</Link>
        </p>
      </div>
    </>
  );
}
