import type { Metadata } from "next";
import Link from "next/link";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { SubBar } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { bundleOffer, loadBundleSettings, onlyChoices, pickable } from "@/domain/bundle";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { BundlePicker, type PickerWorld } from "./bundle-picker";
import styles from "./bundle.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const conf = await loadBundleSettings(getDb());
  return { title: pick(conf.title, locale), robots: { index: false } };
}

type Search = Record<string, string | string[] | undefined>;

/**
 * The bundle's choice (canvas page b5): one paid pack from each world, then one payment. A world with only one pack the
 * person can pick has it picked already; `?pack=` (from a pack page's line) picks that one. Signed out, anyone can look;
 * paying asks to sign in first (the checkout does). `?for=present`: three packs for someone else, so the ones the person
 * has themselves can be picked too, and the button leads to the present's form (which brings its picks back here).
 */
export default async function BundlePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const q = await searchParams;
  const t = getDict(locale);
  const b = t.store.bundle;
  const user = await currentUser();
  const present = q.for === "present";
  const offer = await bundleOffer(getDb(), present ? null : user?.id);
  const title = present ? t.store.present.titleThree : pick(offer.settings.title, locale);
  const bar = <SubBar back={routes.store(locale)} backLabel={t.store.title} label={title} menu={locale} clear={offer.available} />;

  if (!offer.available) {
    return (
      <>
        {bar}
        <div className={`sg-narrow ${styles.closed}`}>
          <h1 className="sg-title">{title}</h1>
          <p className="sg-lead">{offer.settings.enabled ? b.unavailable : b.off}</p>
          {/* they have everything of one world, but someone else may not */}
          {offer.settings.enabled && !present && offer.worlds.every((w) => w.options.length) ? (
            <Link href={routes.bundleForPresent(locale)} className="sg-btn sg-btn--primary">
              <SiteIcon name="gift" size={20} />
              {b.givePick}
            </Link>
          ) : null}
          <Link href={routes.store(locale)} className="sg-btn sg-btn--white">
            {b.toStore}
          </Link>
        </div>
      </>
    );
  }

  const initial: Record<string, string> = { ...onlyChoices(offer) };
  const wanted = typeof q.pack === "string" ? q.pack : null;
  const from = wanted ? offer.worlds.flatMap((w) => w.options.map((o) => ({ w: w.world, p: o.pack }))).find((x) => x.p.slug === wanted) : null;
  if (from && pickable(offer, from.p.id)) initial[from.w] = from.p.slug;
  for (const w of offer.worlds) if (w.options.some((o) => !o.owned && o.pack.slug === q[w.world])) initial[w.world] = String(q[w.world]);

  const worlds: PickerWorld[] = offer.worlds.map((w) => ({
    world: w.world,
    name: t.common.worlds[w.world].title,
    options: w.options.map(({ pack, owned }) => ({
      slug: pack.slug,
      title: pick(pack.title, locale),
      priceCents: pack.priceCents,
      price: formatPrice(pack.priceCents, locale),
      level: pack.intensity,
      levelWord: t.common.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5],
      owned,
      photo: packPhoto(pack),
    })),
  }));

  return (
    <>
      {bar}
      <BundlePicker
        locale={locale}
        title={title}
        lead={fill(present ? b.giveLead : b.lead, { price: formatPrice(offer.settings.priceCents, locale) })}
        bundlePriceCents={offer.settings.priceCents}
        worlds={worlds}
        initial={initial}
        action={present ? routes.giveBundle(locale) : routes.bundleCheckout(locale)}
        present={present}
        giveAction={routes.giveBundle(locale)}
        giveHref={!present && offer.worlds.some((w) => w.options.some((o) => o.owned)) ? routes.bundleForPresent(locale) : null}
        backHref={routes.store(locale)}
        backLabel={t.store.title}
        t={b}
      />
    </>
  );
}
