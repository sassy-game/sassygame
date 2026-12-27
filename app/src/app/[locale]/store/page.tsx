import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/components/content/metadata";
import { SiteIcon } from "@/components/site/icons";
import { SubBar } from "@/components/site/sub-bar";
import { Rail } from "@/components/store/rail";
import { BundleBanner } from "@/components/store/bundle";
import { GiftCardButton } from "@/components/store/gift-card";
import { BestCard, WorldLink } from "@/components/store/store-cards";
import { getDb, type Q } from "@/db/client";
import { bestSellers, rankBestSellers } from "@/domain/best-sellers";
import { bundleOffer, type BundleOffer } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { loadGiftSettings } from "@/domain/gift-cards";
import { listPublishedPacks, ownedPackIds, type Pack } from "@/domain/packs";
import { sitePhotosOrDefault, worldPlace, type SitePhotos } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { matchesStore, storeFiltersOf, storeHref, type StoreFilters } from "@/lib/store-filters";
import { logFailure } from "@/server/log";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "./_shared/pack-grid";
import { SpiceFilter } from "./_shared/spice-filter";
import styles from "./_shared/store.module.css";
import { WorldPage } from "./_shared/world-page";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).store;
  return pageMetadata({ locale, path: routes.store, title: t.title, description: t.catalogue.lead });
}

type Search = Record<string, string | string[] | undefined>;

/**
 * The store (19.12, the owner's note: it felt muddled). The front: the best sellers as a row that moves on by itself,
 * then the three worlds, and at its end the red offer "Kolm maailma" (Maria, 21.12); the gift
 * card is a button beside the title (Maria, 27.12). The "every pack" tile left the front
 * (Maria, 21.12: the three worlds already hold every pack); its shelf still opens from its address. A world shows as on
 * its own page (Maria, 21.12: the same look both ways), every pack as a shelf; both with the spice filter (one step at a
 * time) and free only. All live at /store, the choice in the address (lib/store-filters.ts).
 */
export default async function StorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const search = await searchParams;
  const f = storeFiltersOf(search);
  if (f.view && f.view !== "all") return <WorldPage locale={locale} world={f.view} search={search} from="store" />;
  const t = getDict(locale);
  const db = getDb();
  const user = await currentUser();
  const [all, owned, photos] = await Promise.all([listPublishedPacks(db), ownedPackIds(db, user?.id), sitePhotosOrDefault(db)]);
  return f.view ? (
    <Shelf locale={locale} t={t} f={f} all={all} owned={owned} />
  ) : (
    <Front locale={locale} t={t} all={all} owned={owned} photos={photos} best={await bestOrStore(db, all)} bundle={await offerOrNone(db, user?.id)} gifts={await giftsSold(db)} />
  );
}

/** The best sellers; if the sales cannot be read, the store's own order (logged). */
async function bestOrStore(db: Q, all: Pack[]): Promise<Pack[]> {
  try {
    return await bestSellers(db, all);
  } catch (e) {
    logFailure("[store] reading the best sellers failed", e);
    return rankBestSellers(all, new Map());
  }
}

/** The bundle's offer when this person can take it; if it cannot be read, no offer (logged). */
async function offerOrNone(db: Q, userId: string | undefined): Promise<BundleOffer | null> {
  try {
    const offer = await bundleOffer(db, userId);
    return offer.available ? offer : null;
  } catch (e) {
    logFailure("[store] reading the bundle failed", e);
    return null;
  }
}

/** Are gift cards on sale? If that cannot be read, no button (logged). */
async function giftsSold(db: Q): Promise<boolean> {
  try {
    return (await loadGiftSettings(db)).enabled;
  } catch (e) {
    logFailure("[store] reading the gift cards failed", e);
    return false;
  }
}

type Common = { locale: Locale; t: Dict; all: Pack[]; owned: Set<string>; photos: SitePhotos };

const packsWord = (t: Dict, n: number) => (n === 1 ? t.landing.worlds.packs.one : fill(t.landing.worlds.packs.many, { n }));

function Front({ locale, t, all, owned, photos, best, bundle, gifts }: Common & { best: Pack[]; bundle: BundleOffer | null; gifts: boolean }) {
  const c = t.store.catalogue;
  const count = (w: World) => all.filter((p) => WORLD_OF_KIND[p.kind] === w).length;
  return (
    <div className={`sg-page sg-glows ${styles.front}`}>
      <header className={styles.frontHead}>
        <div className={styles.frontTop}>
          <h1>{t.store.title}</h1>
          {gifts && <GiftCardButton locale={locale} t={t.store.gift} />}
        </div>
        <p className="sg-lead">{c.lead}</p>
        <p className={styles.frontMore}>{c.more}</p>
      </header>

      {best.length > 0 && (
        <div className={`sg-glow ${styles.bestWrap}`}>
          <Rail id="best-title" title={c.bestSellers} t={{ pause: c.pause, play: c.play, prev: c.prev, next: c.next, hint: c.railHint }}>
            {best.map((p, i) => (
              <li key={p.id}>
                <BestCard pack={p} locale={locale} t={t.common} owned={owned.has(p.id)} priority={i === 0} />
              </li>
            ))}
          </Rail>
        </div>
      )}

      <section className={`sg-glow ${styles.worlds}`} data-glow="right" aria-labelledby="worlds-title">
        <h2 id="worlds-title" className={styles.sectionTitle}>
          {c.worlds}
        </h2>
        <ul className={styles.worldList}>
          {WORLDS.map((w) => (
            <li key={w}>
              <WorldLink
                href={storeHref(locale, { view: w })}
                title={t.common.worlds[w].title}
                kicker={t.landing.worlds.kicker[w]}
                count={packsWord(t, count(w))}
                photo={photos[worldPlace(w)]}
                red={w === "room"}
              />
            </li>
          ))}
        </ul>
      </section>

      {bundle && <BundleBanner offer={bundle} locale={locale} t={t} />}
    </div>
  );
}

/** Every pack, from all three worlds: the name on the black, the spice filter, the packs with their world. */
function Shelf({ locale, t, f, all, owned }: Omit<Common, "photos"> & { f: StoreFilters }) {
  const c = t.store.catalogue;
  const packs = all.filter((p) => matchesStore(p, f));
  const filtered = !!(f.level || f.free);

  return (
    <div>
      <SubBar back={routes.store(locale)} backLabel={t.store.title} label={c.allPacks} menu={locale} />
      <header className={styles.shelfText}>
        <Link href={routes.store(locale)} className={styles.backLink}>
          <SiteIcon name="back" size={18} />
          {t.store.title}
        </Link>
        <span className="sg-kicker">{c.allKicker}</span>
        <h1 className={`sg-title ${styles.shelfTitle}`}>{c.allPacks}</h1>
      </header>

      <div className={`sg-page sg-glows ${styles.shelfBody}`}>
        <SpiceFilter
          packs={all}
          f={f}
          shown={packs.length}
          href={(spice) => storeHref(locale, { view: f.view, ...spice })}
          t={c}
          levels={t.common.intensity.levels}
          packsWord={(n) => packsWord(t, n)}
        />

        {packs.length === 0 ? (
          filtered ? (
            <EmptyState text={c.empty} href={storeHref(locale, { view: f.view })} cta={c.clear} />
          ) : (
            <EmptyState text={t.store.world.empty} href={routes.store(locale)} cta={t.store.world.toStore} />
          )
        ) : (
          <section aria-label={c.allPacks} className="sg-glow">
            <PackGrid packs={packs} locale={locale} t={t.common} owned={owned} showWorld />
          </section>
        )}
      </div>
    </div>
  );
}
