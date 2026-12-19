import type { Metadata } from "next";
import { pageMetadata } from "@/components/content/metadata";
import { getDb } from "@/db/client";
import type { World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds } from "@/domain/packs";
import { sitePhotosOrDefault, worldPlace } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { Photo } from "@/components/photo/photo";
import { SubBar } from "@/components/site/sub-bar";
import { UnderBar } from "@/components/site/under-bar";
import { EmptyState, PackCards } from "./pack-grid";
import styles from "./store.module.css";

export async function worldMetadata(params: Promise<{ locale: string }>, world: World): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).common.worlds[world];
  return pageMetadata({ locale, path: (l) => routes.world(l, world), title: t.title, description: t.tagline });
}

/**
 * One world (Questions, Challenges, Game Room), direction F: its photo full-bleed at the top with the name and the intro
 * (running up under the top bar, which is see-through there: UnderBar), then its published packs as photo cards. Challenges first says how its cards work (every pack plays the same way:
 * turn by turn, the cards shuffled).
 */
export async function WorldPage({ locale, world }: { locale: Locale; world: World }) {
  const t = getDict(locale);
  const db = getDb();
  const user = await currentUser();
  const [packs, owned, photos] = await Promise.all([listPublishedPacks(db, { world }), ownedPackIds(db, user?.id), sitePhotosOrDefault(db)]);
  const kicker = world === "room" ? "Sassygame" : t.common.worlds[world].title;

  return (
    <div className={styles.world} data-world={world}>
      <SubBar back={routes.home(locale)} backLabel={t.common.actions.back} overlay />
      <header className={styles.worldHero}>
        <Photo photo={photos[worldPlace(world)]} className={styles.worldPhoto} sizes="100vw" priority />
        <div className={styles.worldText}>
          <UnderBar />
          <span className="sg-kicker">{t.landing.worlds.kicker[world]}</span>
          <h1 className={`sg-title ${styles.worldTitle}`}>{t.common.worlds[world].title}</h1>
          <p className="sg-lead">{t.landing.worlds.more[world]}</p>
        </div>
      </header>
      <div className={`sg-page ${styles.worldPacks}`}>
        {world === "games" ? (
          <section className={styles.legend} aria-labelledby="world-legend">
            <h2 id="world-legend" className="sg-visually-hidden">
              {t.store.world.legendTitle}
            </h2>
            <dl>
              {t.store.world.legend.map((l) => (
                <div key={l.name}>
                  <dt>{l.name}</dt>
                  <dd>{l.text}</dd>
                </div>
              ))}
            </dl>
            <p>{t.store.world.shuffled}</p>
          </section>
        ) : null}
        {packs.length === 0 ? (
          <EmptyState text={t.store.world.empty} href={routes.store(locale)} cta={t.store.world.toStore} />
        ) : (
          // a soft glow behind the packs (the Game Room has its own red light already)
          <section className={world === "room" ? styles.section : `sg-glow ${styles.section}`} aria-labelledby="world-packs">
            <h2 id="world-packs" className={styles.sectionTitle}>
              {t.store.world.packs}
            </h2>
            <PackCards packs={packs} locale={locale} t={t.common} owned={owned} kicker={() => kicker} />
          </section>
        )}
      </div>
    </div>
  );
}
