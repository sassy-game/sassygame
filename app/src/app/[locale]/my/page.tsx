import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { PackItem, PackThumb } from "@/components/packs/pack-item";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { Mark } from "@/components/brand/logo";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND, WORLDS } from "@/domain/game-kinds";
import { contentCounts, favouritePackIds, listPublishedPacks, ownedPackIds, ownedPacks } from "@/domain/packs";
import { startedPlays, unfinished, type Progress } from "@/domain/play/progress";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "./my.module.css";
import { EmojiText } from "@/components/content/emoji-text";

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

/** How much of a pack is played, as a line; the words beside it say the same. */
function Bar({ progress }: { progress: Progress }) {
  return (
    <span className={styles.bar} aria-hidden="true">
      <i style={{ width: `${Math.round((progress.played / progress.total) * 100)}%` }} />
    </span>
  );
}

/** Under a pack's name in the list: how much is played and left, played through, or not started. */
function PackState({ progress, count, scenarios, m }: { progress?: Progress; count: number; scenarios: boolean; m: Dict["account"]["my"] }) {
  const words = scenarios ? m.scenarios : m.cards;
  const size = count === 1 ? words.one : fill(words.many, { n: count });
  if (!progress) return <span className={styles.state}>{`${m.notStarted}, ${size}`}</span>;
  if (progress.done)
    return (
      <span className={styles.state} data-done="">
        <SiteIcon name="check" size={16} />
        {`${m.finished}, ${size}`}
      </span>
    );
  return (
    <>
      <span className={styles.state}>{`${fill(m.done, { n: progress.played, total: progress.total })}, ${fill(m.left, { n: progress.left })}`}</span>
      <Bar progress={progress} />
    </>
  );
}

/**
 * My games (canvas page b7, Maria 23.12): every game in progress with how much is played and how much is left, then one
 * list at a time (My packs or Favourites, chosen in the address so Back works), its packs under the names of their worlds
 * (Maria, 30.12: a player does not know which game belongs where).
 * With no packs and no favourites, an invitation to the free pack.
 */
export default async function MyGames({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ list?: string }> }) {
  const locale = await pageLocale(params);
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.my(locale)));
  const db = getDb();
  // what they bought stays here even after a pack leaves the store (archived)
  const [all, mine, owned, favs, started] = await Promise.all([
    listPublishedPacks(db),
    ownedPacks(db, user.id),
    ownedPackIds(db, user.id),
    favouritePackIds(db, user.id),
    startedPlays(db, user),
  ]);
  const counts = await contentCounts(db, mine);
  const t = getDict(locale);
  const m = t.account.my;
  const favouritePacks = all.filter((p) => favs.has(p.id));
  const showFavourites = (await searchParams).list === "favourites";
  const progressOf = new Map(started.map((s) => [s.pack.id, s.progress]));
  const open = unfinished(started);

  if (mine.length === 0 && favouritePacks.length === 0 && open.length === 0) {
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
  const groups = WORLDS.map((world) => ({ world, packs: list.filter((p) => WORLD_OF_KIND[p.kind] === world) })).filter((g) => g.packs.length > 0);

  return (
    <div className="sg-page sg-glows">
      <h1 className={styles.title}>{m.title}</h1>

      {open.length > 0 && (
        <section className={`sg-glow ${styles.going}`} data-glow="right" aria-labelledby="my-continue">
          <div className={styles.goingHead}>
            <h2 id="my-continue">{m.recent}</h2>
            <span>{fill(m.going, { n: open.length })}</span>
          </div>
          <ul className={styles.cards} data-one={open.length === 1 ? "" : undefined}>
            {open.map(({ pack, at, progress }, i) => (
              <li key={pack.id}>
                <Link href={routes.play(locale, pack.slug)} className={styles.card} data-first={i === 0 ? "" : undefined}>
                  <Photo photo={packPhoto(pack)} className={styles.photo} sizes="(min-width: 720px) 360px, 84px" />
                  <span className={styles.words}>
                    {i === 0 && <span className={styles.kicker}>{m.latest}</span>}
                    <span className={styles.name}><EmojiText text={pick(pack.title, locale)} /></span>
                    <span className={styles.world}>{t.common.worlds[WORLD_OF_KIND[pack.kind]].title}</span>
                    <span className={styles.when}>{fill(m.played, { when: when(at, locale) })}</span>
                  </span>
                  <span className={styles.far}>
                    <span className={styles.farText}>
                      <span>{fill(m.done, { n: progress.played, total: progress.total })}</span>
                      <span>{fill(m.left, { n: progress.left })}</span>
                    </span>
                    <Bar progress={progress} />
                  </span>
                  <span className={styles.go}>
                    <SiteIcon name="play" filled size={20} />
                    <span>{m.continue}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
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

      {groups.length > 0 ? (
        groups.map(({ world, packs }) => (
          <section key={world} aria-labelledby={`my-${world}`}>
            <h2 id={`my-${world}`} className={styles.groupTitle}>
              {t.common.worlds[world].title} <span className={styles.n}>{packs.length}</span>
            </h2>
            <ul className={styles.list}>
              {packs.map((pack) => (
                <li key={pack.id}>
                  {showFavourites ? (
                    <PackItem pack={pack} locale={locale} t={t.common} owned={owned.has(pack.id)} />
                  ) : (
                    <Link href={routes.play(locale, pack.slug)} className={styles.row}>
                      <PackThumb pack={pack} />
                      <span className={styles.rowText}>
                        <span className={styles.name}><EmojiText text={pick(pack.title, locale)} /></span>
                        <PackState progress={progressOf.get(pack.id)} count={counts.get(pack.id) ?? 0} scenarios={pack.kind === "scenarios"} m={m} />
                      </span>
                      <span className={styles.round} aria-hidden="true">
                        <SiteIcon name="play" filled size={20} />
                      </span>
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))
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
