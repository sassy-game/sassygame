import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { packPhoto } from "@/components/photo/photos";
import { SubBar } from "@/components/site/sub-bar";
import { UnderBar } from "@/components/site/under-bar";
import { BundleFan } from "@/components/store/bundle";
import { getDb } from "@/db/client";
import { bundleOffer, bundleTotals, resolvePicks } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { paymentMethods } from "@/server/payments";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { presentPayAction } from "../../../gift/_shared/actions";
import { presentFormSetup } from "../../../gift/_shared/form-setup";
import { PresentForm } from "../../../gift/_shared/present-form";
import styles from "../../../gift/_shared/present.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.present.titleThree, robots: { index: false } };
}

type Search = Record<string, string | string[] | undefined>;

/** Giving the bundle (canvas page b9): the three packs picked in the choice, on its red, then the same form as for one game. */
export default async function GiveBundlePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const q = await searchParams;
  const picks: Record<string, string> = {};
  for (const w of WORLDS) if (typeof q[w] === "string") picks[w] = q[w];
  const db = getDb();
  // nobody's own packs count here: a present may well be something the giver has
  const offer = await bundleOffer(db, null);
  const packs = resolvePicks(offer, Object.values(picks));
  if (!packs) redirect(routes.bundleForPresent(locale));

  const t = getDict(locale);
  const p = t.store.present;
  const { priceCents } = bundleTotals(offer.settings.priceCents, packs);
  const [a, b, c] = packs.map((x) => pick(x.title, locale));
  const [setup, user, methods] = await Promise.all([presentFormSetup(db, locale, t.store), currentUser(), paymentMethods()]);
  return (
    <>
      <SubBar back={routes.bundleForPresent(locale, picks)} backLabel={t.common.actions.back} label={p.bar} clear />
      <div className={`sg-narrow ${styles.page}`}>
        <header className={styles.red}>
          <UnderBar phone />
          <BundleFan cards={packs.map((x) => ({ world: t.common.worlds[WORLD_OF_KIND[x.kind]].title, photo: packPhoto(x) }))} />
          <h1>{p.titleThree}</h1>
          <p>{fill(p.three, { a, b, c })}</p>
        </header>
        {!methods.length && <p className="sg-note">{t.store.checkout.errors.notAvailable}</p>}
        <PresentForm action={presentPayAction.bind(null, locale, { picks })} priceCents={priceCents} methods={methods} {...setup} />
        <p className={styles.fine}>
          {p.fineThree}
          {user ? null : ` ${t.store.gift.signIn}`} <Link href={routes.legal(locale, "refunds")}>{t.common.footer.refunds}</Link>
        </p>
      </div>
    </>
  );
}
