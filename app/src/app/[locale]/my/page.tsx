import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { MiniDeck, PackItem } from "@/components/packs/pack-item";
import { Mark } from "@/components/brand/logo";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { contentCounts, favouritePackIds, listPublishedPacks, ownedPackIds, ownedPacks, recentPlays } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "./my.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.my.title, robots: { index: false } };
}

const DAY = 86_400_000;

/** "yesterday", "3 days ago", in the page's language. */
function when(date: Date, locale: Locale, now = Date.now()): string {
  const days = Math.round((new Date(now).setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / DAY);
  return new Intl.RelativeTimeFormat(locale, { numeric: "auto" }).format(-Math.max(0, days), "day");
}

/**
 * My games: the game to continue, then one list at a time (My packs or Favourites, chosen in the address so Back works).
 * With no packs and no favourites, an invitation to the free pack.
 */
export default async function MyGames({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ list?: string }> }) {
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
    recentPlays(db, user.id, 50),
  ]);
  const counts = await contentCounts(db, recent.map((r) => r.pack));
  const t = getDict(locale);
  const m = t.account.my;
  const favouritePacks = all.filter((p) => favs.has(p.id));
  const showFavourites = (await searchParams).list === "favourites";
  const playOf = new Map(recent.map((r) => [r.pack.id, r]));

  const progress = (packId: string) => {
    const r = playOf.get(packId);
    const total = counts.get(packId) ?? 0;
    if (!r) return null;
    const n = Math.min(r.position + 1, total);
    return { n, total, done: total > 0 && n >= total, at: r.lastPlayedAt };
  };
  const current = recent.find((r) => {
    const p = progress(r.pack.id);
    return p && p.total > 0 && !p.done;
  });
  const state = (packId: string) => {
    const p = progress(packId);
    if (!p) return m.notStarted;
    if (p.done) return m.finished;
    return fill(m.played, { when: when(p.at, locale) });
  };

  if (mine.length === 0 && favouritePacks.length === 0 && !current) {
    const free = all.find((p) => p.priceCents === 0);
    return (
      <div className="sg-page">
        <h1 className={styles.title}>{m.title}</h1>
        <div className={styles.empty}>
          <span className={styles.pair} aria-hidden="true">
            <span className="sg-card sg-card--back">
              <Mark size={34} />
            </span>
            <span className="sg-card sg-card--back">
              <Mark size={34} />
            </span>
          </span>
          <h2>{m.emptyTitle}</h2>
          <p className="sg-muted">{m.emptyLead}</p>
          {free && (
            <Link href={routes.pack(locale, free.slug)} className="sg-btn sg-btn--primary" data-world={WORLD_OF_KIND[free.kind]}>
              {fill(m.playFree, { title: pick(free.title, locale) })}
            </Link>
          )}
          <Link href={routes.store(locale)} className="sg-btn sg-btn--text">
            {m.toStore}
          </Link>
        </div>
      </div>
    );
  }

  const list = showFavourites ? favouritePacks : mine;
  const cp = current ? progress(current.pack.id) : null;

  return (
    <div className="sg-page">
      <h1 className={styles.title}>{m.title}</h1>

      {current && cp && (
        <section
          className={styles.cont}
          data-world={WORLD_OF_KIND[current.pack.kind]}
          style={current.pack.accent ? ({ "--accent": current.pack.accent } as React.CSSProperties) : undefined}
          aria-labelledby="my-continue"
        >
          <div className={styles.contTop}>
            <MiniDeck pack={current.pack} />
            <span className={styles.contBody}>
              <span id="my-continue" className={styles.kicker}>
                {m.continue}
              </span>
              <span className={styles.contTitle}>{pick(current.pack.title, locale)}</span>
              <span className={styles.contSub}>{fill(m.cardOf, { n: cp.n, total: cp.total })}</span>
            </span>
          </div>
          <div className={styles.prog} role="img" aria-label={fill(m.progress, { n: cp.n, total: cp.total })}>
            <i style={{ width: `${Math.round((cp.n / cp.total) * 100)}%` }} />
          </div>
          <Link href={routes.play(locale, current.pack.slug)} className="sg-btn sg-btn--primary sg-btn--block">
            {m.continue}
          </Link>
        </section>
      )}

      <nav className={styles.seg} aria-label={m.title}>
        <Link href={routes.my(locale)} aria-current={!showFavourites ? "page" : undefined} scroll={false}>
          {m.owned} <span className={styles.n}>{mine.length}</span>
        </Link>
        <Link href={`${routes.my(locale)}?list=favourites`} aria-current={showFavourites ? "page" : undefined} scroll={false}>
          {m.favourites} <span className={styles.n}>{favouritePacks.length}</span>
        </Link>
      </nav>

      {list.length > 0 ? (
        <ul className={styles.list}>
          {list.map((pack) => (
            <li key={pack.id}>
              {showFavourites ? (
                <PackItem pack={pack} locale={locale} t={t.common} owned={owned.has(pack.id)} />
              ) : (
                <PackItem
                  pack={pack}
                  locale={locale}
                  t={t.common}
                  owned
                  href={routes.play(locale, pack.slug)}
                  sub={state(pack.id)}
                  action={t.common.actions.play}
                />
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className={styles.listEmpty}>
          <p className="sg-muted">{showFavourites ? m.favouritesEmpty : m.ownedEmpty}</p>
          <Link href={routes.store(locale)} className="sg-btn sg-btn--ghost">
            {m.toStore}
          </Link>
        </div>
      )}
    </div>
  );
}
