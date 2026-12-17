import type { Metadata } from "next";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { PackRow, SectionHead } from "@/components/content/pack-row";
import { ConsentNote } from "@/components/home/consent-note";
import { ContinueList } from "@/components/home/continue-list";
import { Hero } from "@/components/home/hero";
import { HowItWorks } from "@/components/home/how-it-works";
import { Worlds } from "@/components/home/worlds";
import { PostList } from "@/components/journal/post-card";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { pickHeroCard, type HeroCard } from "@/domain/hero-card";
import { listPublishedPacks, ownedPackIds, recentPlays, type Pack } from "@/domain/packs";
import { listPublishedPosts, type Post } from "@/domain/posts";
import { defaultSitePhotos, sitePhotosOrDefault, type SitePhotos } from "@/domain/site-photos";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { logFailure } from "@/server/log";
import { currentUser } from "@/server/session";
import styles from "@/components/home/home.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).landing.meta;
  return pageMetadata({ locale, path: routes.home, title: { absolute: `SASSYGAME · ${t.title}` }, description: t.description });
}

type HomeData = { packs: Pack[]; posts: Post[]; continuing: Pack[]; owned: Set<string>; photos: SitePhotos; card: HeroCard | null };

/** Everything the home page reads. A failing database still shows the page, without the lists (logged). */
async function loadHome(locale: Locale): Promise<HomeData> {
  const user = await currentUser();
  try {
    const db = getDb();
    const [packs, posts, plays, owned, photos, card] = await Promise.all([
      listPublishedPacks(db),
      listPublishedPosts(db, { limit: 3 }),
      user ? recentPlays(db, user.id, 6) : Promise.resolve([]),
      ownedPackIds(db, user?.id),
      sitePhotosOrDefault(db),
      pickHeroCard(db, locale),
    ]);
    return { packs, posts, continuing: plays.map((p) => p.pack), owned, photos, card };
  } catch (e) {
    logFailure("[home] loading failed", e);
    return { packs: [], posts: [], continuing: [], owned: new Set(), photos: defaultSitePhotos(), card: null };
  }
}

/** How many packs "Start with these" shows: one row at full HD. */
const STARTERS = 6;

/** The pack the hero invites to: a free featured pack, else any free pack. */
const freeStarter = (packs: Pack[]) => packs.find((p) => p.featured && p.priceCents === 0) ?? packs.find((p) => p.priceCents === 0);

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = localeOr404((await params).locale);
  const dict = getDict(locale);
  const t = dict.landing;
  const { packs, posts, continuing, owned, photos, card } = await loadHome(locale);

  const starter = freeStarter(packs);
  const cta = starter
    ? { href: routes.play(locale, starter.slug), label: fill(t.hero.cta, { title: pick(starter.title, locale) }) }
    : { href: routes.store(locale), label: t.hero.ctaStore };
  // the owner's featured packs first, then the others, up to one full row on a wide screen (17.12: three left half of it empty)
  const featured = [...packs.filter((p) => p.featured), ...packs.filter((p) => !p.featured)].slice(0, packs.some((p) => p.featured) ? STARTERS : 0);
  const tileTexts = { price: dict.common.price, worlds: dict.common.worlds };
  const counts = Object.fromEntries(WORLDS.map((w) => [w, packs.filter((p) => WORLD_OF_KIND[p.kind] === w).length])) as Record<World, number>;

  return (
    <>
      <Hero
        kicker={t.hero.kicker}
        title={t.hero.title}
        lead={t.hero.lead}
        cta={cta}
        browse={{ href: routes.store(locale), label: t.hero.browse }}
        card={
          card && {
            label: t.hero.card[card.type],
            line: card.line,
            pack: pick(card.pack.title, locale),
            place: fill(t.hero.card.of, { n: card.n, total: card.total }),
            href: routes.pack(locale, card.pack.slug),
            photo: photos["home-card"],
          }
        }
        photos={{ main: photos["home-hero"], side: [photos["home-side-1"], photos["home-side-2"]] }}
      />
      <div className={`sg-page ${styles.home}`}>
        <Worlds
          locale={locale}
          title={t.worlds.title}
          lead={t.worlds.lead}
          worlds={dict.common.worlds}
          t={t.worlds}
          counts={counts}
          photos={{ questions: photos["world-questions"], games: photos["world-games"], room: photos["world-room"] }}
        />

        {continuing.length > 0 && (
          <section className={styles.section} aria-labelledby="continue-title">
            <SectionHead id="continue-title" title={t.continue.title} lead={t.continue.lead} />
            <ContinueList packs={continuing} locale={locale} worlds={dict.common.worlds} />
          </section>
        )}

        {featured.length > 0 && (
          <section className={styles.section} aria-labelledby="featured-title">
            <SectionHead id="featured-title" title={t.featured.title} link={{ href: routes.store(locale), label: dict.common.actions.seeAll }} />
            <PackRow packs={featured} locale={locale} t={tileTexts} owned={owned} />
          </section>
        )}

        <HowItWorks t={t.how} />

        {posts.length > 0 && (
          <section className={styles.section} aria-labelledby="journal-title">
            <SectionHead id="journal-title" title={dict.journal.title} lead={t.journal.lead} link={{ href: routes.journal(locale), label: t.journal.readAll }} />
            <PostList posts={posts} locale={locale} compact fill />
          </section>
        )}

        <ConsentNote t={t.consent} termsHref={routes.legal(locale, "terms")} />
      </div>
    </>
  );
}
