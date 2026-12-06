import type { Metadata } from "next";
import { pageMetadata } from "@/components/content/metadata";
import { getDb } from "@/db/client";
import { KINDS_OF_WORLD, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { EmptyState, PackGrid } from "./pack-grid";
import styles from "./store.module.css";

export async function worldMetadata(params: Promise<{ locale: string }>, world: World): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).common.worlds[world];
  return pageMetadata({ locale, path: (l) => routes.world(l, world), title: t.title, description: t.tagline });
}

/** One world (QUESTIONS, GAMES, GAME ROOM): its title, tagline and published packs. GAMES is grouped by how a pack is played. */
export async function WorldPage({ locale, world }: { locale: Locale; world: World }) {
  const t = getDict(locale);
  const db = getDb();
  const user = await currentUser();
  const [packs, owned] = await Promise.all([listPublishedPacks(db, { world }), ownedPackIds(db, user?.id)]);
  const groups =
    world === "games"
      ? KINDS_OF_WORLD.games.map((kind) => ({ kind, packs: packs.filter((p) => p.kind === kind) })).filter((g) => g.packs.length > 0)
      : null;

  return (
    <div className="sg-page" data-world={world}>
      <header className={styles.head}>
        <h1 className={styles.worldTitle}>{t.common.worlds[world].title}</h1>
        <p className="sg-lead">{t.common.worlds[world].tagline}</p>
      </header>
      {packs.length === 0 ? (
        <EmptyState text={t.store.world.empty} href={routes.store(locale)} cta={t.store.world.toStore} />
      ) : groups ? (
        groups.map((g) => (
          <section key={g.kind} className={styles.section} aria-labelledby={`kind-${g.kind}`}>
            <div className={styles.sectionHead}>
              <h2 id={`kind-${g.kind}`}>{t.store.kinds[g.kind as keyof typeof t.store.kinds]}</h2>
            </div>
            <PackGrid packs={g.packs} locale={locale} t={t.common} owned={owned} />
          </section>
        ))
      ) : (
        <PackGrid packs={packs} locale={locale} t={t.common} owned={owned} />
      )}
    </div>
  );
}
