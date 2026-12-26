import type { Metadata } from "next";
import { pageMetadata } from "@/components/content/metadata";
import { Steps } from "@/components/content/steps";
import { VoluntaryNote } from "@/components/content/voluntary-note";
import { PhotoTurns, TurnControls, TurnPhotos, TurnSwipe } from "@/components/photo/photo-turns";
import { SubBar } from "@/components/site/sub-bar";
import { UnderBar } from "@/components/site/under-bar";
import { getDb } from "@/db/client";
import type { World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds } from "@/domain/packs";
import { sitePhotosOrDefault, worldPhotos } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { matchesStore, storeFiltersOf, storeHref, worldHref, type StoreFilters, type StoreSearch } from "@/lib/store-filters";
import { currentUser } from "@/server/session";
import { EmptyState, PackGrid } from "./pack-grid";
import { SpiceFilter } from "./spice-filter";
import styles from "./store.module.css";

export async function worldMetadata(params: Promise<{ locale: string }>, world: World): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).common.worlds[world];
  return pageMetadata({ locale, path: (l) => routes.world(l, world), title: t.title, description: t.tagline });
}

/**
 * One world (Questions, Challenges, Game Room), direction F: its photos full-bleed at the top, taking turns (Maria, 21.12:
 * up to five, set in Pildid; a phone can swipe them), with the name and what it is (running up under the top bar, which is see-through there:
 * UnderBar), then the same parts on all three (Maria,
 * 20.12): how it works in three steps, the spice filter and the packs as tiles. Challenges also shows its three kinds of
 * card; each says that every game is voluntary (Maria, 26.12; before that only the Game Room did). The store shows a world the same way (Maria, 21.12: the same
 * look whichever way you come in), with the way back and the filter's links staying in the store (`from`).
 */
export async function WorldPage({ locale, world, search, from = "home" }: { locale: Locale; world: World; search: StoreSearch; from?: "home" | "store" }) {
  const t = getDict(locale);
  const w = t.store.world;
  const c = t.store.catalogue;
  const db = getDb();
  const user = await currentUser();
  const [packs, owned, photos] = await Promise.all([listPublishedPacks(db, { world }), ownedPackIds(db, user?.id), sitePhotosOrDefault(db)]);
  const { level, free } = storeFiltersOf(search);
  const f = { level, free };
  const shown = packs.filter((p) => matchesStore(p, f));
  const packsWord = (n: number) => (n === 1 ? t.landing.worlds.packs.one : fill(t.landing.worlds.packs.many, { n }));
  const inStore = from === "store";
  const here = (spice: StoreFilters) => (inStore ? storeHref(locale, { view: world, ...spice }) : worldHref(locale, world, spice));
  const top = worldPhotos(photos, world);

  return (
    <div className={styles.world} data-world={world}>
      <SubBar back={inStore ? routes.store(locale) : routes.home(locale)} backLabel={inStore ? t.store.title : t.common.actions.back} menu={locale} overlay />
      <PhotoTurns count={top.length}>
        <TurnSwipe className={styles.worldHero}>
          <TurnPhotos photos={top} className={styles.worldPhoto} sizes="100vw" />
          <div className={styles.worldText}>
            <UnderBar />
            <TurnControls pause={w.photosPause} play={w.photosPlay} className={styles.worldTurns} />
            <span className="sg-kicker">{t.landing.worlds.kicker[world]}</span>
            <h1 className={`sg-title ${styles.worldTitle}`}>{t.common.worlds[world].title}</h1>
            <p className="sg-lead">{t.landing.worlds.more[world]}</p>
            <VoluntaryNote title={world === "room" ? w.note.titleRoom : w.note.title} text={w.note.text} />
          </div>
        </TurnSwipe>
      </PhotoTurns>
      <div className={`sg-page sg-glows ${styles.worldPacks}`}>
        <section className={styles.worldPart} aria-labelledby="world-how">
          <h2 id="world-how" className={styles.sectionTitle}>
            {t.landing.how.title}
          </h2>
          <Steps items={w.steps[world]} />
        </section>

        {world === "games" ? (
          <section className={styles.worldPart} aria-labelledby="world-kinds">
            <h2 id="world-kinds" className={styles.sectionTitle}>
              {w.kindsTitle}
            </h2>
            <ul className={styles.kinds}>
              {(["question", "choice", "deed"] as const).map((k) => (
                <li key={k} className={styles.kind} data-red={k === "deed" ? "" : undefined}>
                  <span className={styles.kindName}>{w.kinds[k].name}</span>
                  <strong>{w.kinds[k].title}</strong>
                  <span>{w.kinds[k].text}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {packs.length === 0 ? (
          <div className={styles.worldPart}>
            <EmptyState text={w.empty} href={routes.store(locale)} cta={w.toStore} />
          </div>
        ) : (
          // a soft glow behind the packs (the Game Room has its own red light already)
          <section className={`${styles.worldPart} ${world === "room" ? "" : "sg-glow"}`} aria-label={w.packs}>
            <SpiceFilter
              packs={packs}
              f={f}
              shown={shown.length}
              href={here}
              t={c}
              levels={t.common.intensity.levels}
              packsWord={packsWord}
            />
            {shown.length === 0 ? (
              <EmptyState text={c.empty} href={here({})} cta={c.clear} />
            ) : (
              <PackGrid packs={shown} locale={locale} t={t.common} owned={owned} />
            )}
          </section>
        )}
      </div>
    </div>
  );
}
