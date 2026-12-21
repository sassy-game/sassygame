import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/components/content/metadata";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { SubBar } from "@/components/site/sub-bar";
import { UnderBar } from "@/components/site/under-bar";
import { Rail } from "@/components/store/rail";
import { BundleBanner } from "@/components/store/bundle";
import { BestCard, WorldLink } from "@/components/store/store-cards";
import { getDb, type Q } from "@/db/client";
import { bestSellers, rankBestSellers } from "@/domain/best-sellers";
import { bundleOffer, type BundleOffer } from "@/domain/bundle";
import { WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds, type Pack } from "@/domain/packs";
import { sitePhotosOrDefault, worldPlace, type SitePhotos } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { inView, matchesStore, storeFiltersOf, storeHref, type StoreFilters } from "@/lib/store-filters";
import { logFailure } from "@/server/log";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "./_shared/pack-grid";
import { SpiceFilter } from "./_shared/spice-filter";
import styles from "./_shared/store.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).store;
  return pageMetadata({ locale, path: routes.store, title: t.title, description: t.catalogue.lead });
}

type Search = Record<string, string | string[] | undefined>;

/**
 * The store (19.12, the owner's note: it felt muddled). The front: the best sellers as a row that moves on by itself,
 * then the three worlds and "every pack". Choosing one shows its packs, with the spice filter (one step at a time) and
 * free only. Both live at /store, the choice in the address (lib/store-filters.ts).
 */
export default async function StorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const f = storeFiltersOf(await searchParams);
  const t = getDict(locale);
  const db = getDb();
  const user = await currentUser();
  const [all, owned, photos] = await Promise.all([listPublishedPacks(db), ownedPackIds(db, user?.id), sitePhotosOrDefault(db)]);
  return f.view ? (
    <Shelf locale={locale} t={t} f={f} all={all} owned={owned} photos={photos} />
  ) : (
    <Front locale={locale} t={t} all={all} owned={owned} photos={photos} best={await bestOrStore(db, all)} bundle={await offerOrNone(db, user?.id)} />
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

type Common = { locale: Locale; t: Dict; all: Pack[]; owned: Set<string>; photos: SitePhotos };

const packsWord = (t: Dict, n: number) => (n === 1 ? t.landing.worlds.packs.one : fill(t.landing.worlds.packs.many, { n }));

function Front({ locale, t, all, owned, photos, best, bundle }: Common & { best: Pack[]; bundle: BundleOffer | null }) {
  const c = t.store.catalogue;
  const count = (w: World) => all.filter((p) => WORLD_OF_KIND[p.kind] === w).length;
  // "every pack": one cover from each world, the world's own photo where it has none yet
  const fan = WORLDS.map((w) => {
    const first = all.find((p) => WORLD_OF_KIND[p.kind] === w);
    return first ? packPhoto(first) : photos[worldPlace(w)];
  });
  return (
    <div className={`sg-page ${styles.front}`}>
      <header className={styles.frontHead}>
        <h1>{t.store.title}</h1>
        <p className="sg-lead">{c.lead}</p>
        <p className={styles.frontMore}>{c.more}</p>
      </header>

      {bundle && <BundleBanner offer={bundle} locale={locale} t={t} />}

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
          <li>
            <WorldLink href={storeHref(locale, { view: "all" })} title={c.allPacks} kicker={c.allKicker} count={packsWord(t, all.length)} fan={fan} />
          </li>
        </ul>
      </section>
    </div>
  );
}

function Shelf({ locale, t, f, all, owned, photos }: Common & { f: StoreFilters }) {
  const c = t.store.catalogue;
  const world = f.view === "all" ? undefined : f.view;
  const here = all.filter((p) => inView(p, f.view));
  const packs = here.filter((p) => matchesStore(p, f));
  const filtered = !!(f.level || f.free);

  return (
    <div className={styles.shelf} data-world={world ?? "all"}>
      <SubBar back={routes.store(locale)} backLabel={t.store.title} label={world ? undefined : c.allPacks} overlay={!!world} />
      <header className={styles.shelfHero}>
        {world ? <Photo photo={photos[worldPlace(world)]} className={styles.shelfPhoto} sizes="100vw" priority /> : null}
        <div className={styles.shelfText}>
          {world ? <UnderBar /> : null}
          <Link href={routes.store(locale)} className={styles.backLink}>
            <SiteIcon name="back" size={18} />
            {t.store.title}
          </Link>
          <span className="sg-kicker">{world ? t.store.title : c.allKicker}</span>
          <h1 className={`sg-title ${styles.shelfTitle}`}>{world ? t.common.worlds[world].title : c.allPacks}</h1>
          {world ? <p className="sg-lead">{t.common.worlds[world].tagline}</p> : null}
        </div>
      </header>

      <div className={`sg-page ${styles.shelfBody}`}>
        <SpiceFilter
          packs={here}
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
          <section aria-label={world ? t.common.worlds[world].title : c.allPacks} className={world === "room" ? undefined : "sg-glow"}>
            <PackGrid packs={packs} locale={locale} t={t.common} owned={owned} showWorld={!world} />
          </section>
        )}
      </div>
    </div>
  );
}
