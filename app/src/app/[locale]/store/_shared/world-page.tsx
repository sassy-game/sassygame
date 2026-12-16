import type { Metadata } from "next";
import { pageMetadata } from "@/components/content/metadata";
import { getDb } from "@/db/client";
import { KINDS_OF_WORLD, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds } from "@/domain/packs";
import { sitePhotosOrDefault, worldPlace } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { Photo } from "@/components/photo/photo";
import { SubBar } from "@/components/site/sub-bar";
import { EmptyState, PackCards } from "./pack-grid";
import styles from "./store.module.css";

export async function worldMetadata(params: Promise<{ locale: string }>, world: World): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).common.worlds[world];
  return pageMetadata({ locale, path: (l) => routes.world(l, world), title: t.title, description: t.tagline });
}

/**
 * One world (Questions, Challenges, Game Room), direction F: its photo full-bleed at the top with the name and the intro,
 * then its published packs as photo cards. Challenges is grouped by how a pack is played.
 */
export async function WorldPage({ locale, world }: { locale: Locale; world: World }) {
  const t = getDict(locale);
  const db = getDb();
  const user = await currentUser();
  const [packs, owned, photos] = await Promise.all([listPublishedPacks(db, { world }), ownedPackIds(db, user?.id), sitePhotosOrDefault(db)]);
  const groups =
    world === "games"
      ? KINDS_OF_WORLD.games.map((kind) => ({ kind, packs: packs.filter((p) => p.kind === kind) })).filter((g) => g.packs.length > 0)
      : null;
  const kindLabel = (kind: string) => t.store.kinds[kind as keyof typeof t.store.kinds] ?? t.common.worlds[world].title;

  return (
    <div className={styles.world} data-world={world}>
      <SubBar back={routes.home(locale)} backLabel={t.common.actions.back} overlay />
      <header className={styles.worldHero}>
        <Photo photo={photos[worldPlace(world)]} className={styles.worldPhoto} sizes="100vw" priority />
        <div className={styles.worldText}>
          <span className="sg-kicker">{t.landing.worlds.kicker[world]}</span>
          <h1 className={`sg-title ${styles.worldTitle}`}>{t.common.worlds[world].title}</h1>
          <p className="sg-lead">{t.landing.worlds.more[world]}</p>
        </div>
      </header>
      <div className={`sg-page ${styles.worldPacks}`}>
        {packs.length === 0 ? (
          <EmptyState text={t.store.world.empty} href={routes.store(locale)} cta={t.store.world.toStore} />
        ) : groups ? (
          groups.map((g) => (
            <section key={g.kind} className={styles.section} aria-labelledby={`kind-${g.kind}`}>
              <h2 id={`kind-${g.kind}`} className={styles.sectionTitle}>
                {kindLabel(g.kind)}
              </h2>
              <PackCards packs={g.packs} locale={locale} t={t.common} owned={owned} kicker={() => kindLabel(g.kind)} />
            </section>
          ))
        ) : (
          <section className={styles.section} aria-labelledby="world-packs">
            <h2 id="world-packs" className={styles.sectionTitle}>
              {t.store.world.packs}
            </h2>
            <PackCards packs={packs} locale={locale} t={t.common} owned={owned} kicker={() => "Sassygame"} />
          </section>
        )}
      </div>
    </div>
  );
}
