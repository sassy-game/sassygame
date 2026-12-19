import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/components/content/metadata";
import { Pips } from "@/components/packs/pack-item";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { SubBar } from "@/components/site/sub-bar";
import { UnderBar } from "@/components/site/under-bar";
import { Rail } from "@/components/store/rail";
import { BestCard, WorldLink } from "@/components/store/store-cards";
import { getDb, type Q } from "@/db/client";
import { bestSellers, rankBestSellers } from "@/domain/best-sellers";
import { WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds, type Pack } from "@/domain/packs";
import { sitePhotosOrDefault, worldPlace, type SitePhotos } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { inView, levelsOf, matchesStore, storeFiltersOf, storeHref, type StoreFilters } from "@/lib/store-filters";
import { logFailure } from "@/server/log";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "./_shared/pack-grid";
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
    <Front locale={locale} t={t} all={all} owned={owned} photos={photos} best={await bestOrStore(db, all)} />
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

type Common = { locale: Locale; t: Dict; all: Pack[]; owned: Set<string>; photos: SitePhotos };

const packsWord = (t: Dict, n: number) => (n === 1 ? t.landing.worlds.packs.one : fill(t.landing.worlds.packs.many, { n }));

function Front({ locale, t, all, owned, photos, best }: Common & { best: Pack[] }) {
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
  const levels = levelsOf(f.level ? [...here, { intensity: f.level }] : here);
  const hasFree = here.some((p) => p.priceCents === 0);
  const showFree = (hasFree && here.some((p) => p.priceCents > 0)) || !!f.free;
  const filtered = !!(f.level || f.free);
  const toggle = (key: string, label: React.ReactNode, on: boolean, href: string) => (
    <Link key={key} href={href} className={styles.chip} role="button" aria-pressed={on} scroll={false}>
      {label}
    </Link>
  );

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
        {(levels.length > 1 || showFree) && (
          <nav className={styles.spice} aria-label={c.filters}>
            <div className={styles.spiceHead}>
              <span id="spice-label" className={styles.spiceLabel}>
                {c.spice}
              </span>
              <span className={styles.count} aria-live="polite">
                {filtered ? fill(c.shown, { n: packs.length, total: here.length }) : packsWord(t, here.length)}
                {filtered ? (
                  <Link href={storeHref(locale, { view: f.view })} className={styles.clear} scroll={false}>
                    {c.clear}
                  </Link>
                ) : null}
              </span>
            </div>
            <div className={styles.scroll}>
              <div className={styles.chips} role="group" aria-labelledby="spice-label">
                {levels.length > 1 && toggle("all", c.all, !f.level, storeHref(locale, f, { level: undefined }))}
                {levels.length > 1 &&
                  levels.map((l) =>
                    toggle(
                      `l${l}`,
                      <>
                        <Pips level={l} />
                        {t.common.intensity.levels[l as 1 | 2 | 3 | 4 | 5]}
                      </>,
                      f.level === l,
                      storeHref(locale, f, { level: f.level === l ? undefined : l }),
                    ),
                  )}
                {levels.length > 1 && showFree ? <span className={styles.sep} aria-hidden="true" /> : null}
                {showFree && toggle("free", c.free, !!f.free, storeHref(locale, f, { free: !f.free || undefined }))}
              </div>
            </div>
          </nav>
        )}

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
