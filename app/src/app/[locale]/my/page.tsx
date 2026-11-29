import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { favouritePackIds, listPublishedPacks, ownedPackIds, ownedPacks, recentPlays } from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "../store/_shared/pack-grid";
import styles from "../store/_shared/store.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.my.title, robots: { index: false } };
}

/** The packs a person owns, their favourites and what they played last (with Continue). */
export default async function MyGames({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await pageLocale(params);
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.my(locale)));
  const db = getDb();
  // what they bought stays here even after a pack leaves the store (archived)
  const [all, mine, owned, favs, recent] = await Promise.all([
    listPublishedPacks(db),
    ownedPacks(db, user.id),
    ownedPackIds(db, user.id),
    favouritePackIds(db, user.id),
    recentPlays(db, user.id),
  ]);
  const t = getDict(locale);
  const m = t.account.my;
  const favouritePacks = all.filter((p) => favs.has(p.id));
  const store = routes.store(locale);

  return (
    <div className="sg-page">
      <header className={styles.head}>
        <h1>{m.title}</h1>
        <p className="sg-lead">{m.lead}</p>
      </header>

      {recent.length > 0 && (
        <section className={styles.section} aria-labelledby="my-recent">
          <div className={styles.sectionHead}>
            <h2 id="my-recent">{m.recent}</h2>
          </div>
          <PackGrid
            packs={recent.map((r) => r.pack)}
            locale={locale}
            t={t.common}
            owned={owned}
            below={(pack) => (
              <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--quiet sg-btn--block">
                {m.continue}
              </Link>
            )}
          />
        </section>
      )}

      <section className={styles.section} aria-labelledby="my-owned">
        <div className={styles.sectionHead}>
          <h2 id="my-owned">{m.owned}</h2>
        </div>
        {mine.length > 0 ? (
          <PackGrid packs={mine} locale={locale} t={t.common} owned={owned} />
        ) : (
          <EmptyState text={m.ownedEmpty} href={store} cta={m.toStore} />
        )}
      </section>

      <section id="favourites" className={styles.section} aria-labelledby="my-favourites">
        <div className={styles.sectionHead}>
          <h2 id="my-favourites">{m.favourites}</h2>
        </div>
        {favouritePacks.length > 0 ? (
          <PackGrid packs={favouritePacks} locale={locale} t={t.common} owned={owned} />
        ) : (
          <EmptyState text={m.favouritesEmpty} href={store} cta={m.toStore} />
        )}
      </section>
    </div>
  );
}
