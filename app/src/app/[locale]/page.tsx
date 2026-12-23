import type { Metadata } from "next";
import { localeOr404 } from "@/components/content/locale";
import { pageMetadata } from "@/components/content/metadata";
import { PackRow, SectionHead } from "@/components/content/pack-row";
import { ConsentNote } from "@/components/home/consent-note";
import { ContinueList } from "@/components/home/continue-list";
import { Hero, type HeroSlide } from "@/components/home/hero";
import { Intro } from "@/components/home/intro";
import { WhoFor } from "@/components/home/who-for";
import { Worlds } from "@/components/home/worlds";
import { PostList } from "@/components/journal/post-card";
import { priceLabel } from "@/components/packs/pack-tile";
import { packPhoto } from "@/components/photo/photos";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds, type Pack } from "@/domain/packs";
import { startedPlays, unfinished } from "@/domain/play/progress";
import { listPublishedPosts, type Post } from "@/domain/posts";
import { defaultSitePhotos, sitePhotosOrDefault, worldPlace, type SitePhotos } from "@/domain/site-photos";
import { startPack, WHO_DEFAULTS, WHO_KEYS, whoForOrDefault, type WhoFor as WhoForTexts } from "@/domain/who-for";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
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

type HomeData = { packs: Pack[]; posts: Post[]; continuing: Pack[]; owned: Set<string>; photos: SitePhotos; who: WhoForTexts };

/** Everything the home page reads. A failing database still shows the page, without the lists (logged). */
async function loadHome(): Promise<HomeData> {
  const user = await currentUser();
  try {
    const db = getDb();
    const [packs, posts, plays, owned, photos, who] = await Promise.all([
      listPublishedPacks(db),
      listPublishedPosts(db, { limit: 3 }),
      user ? startedPlays(db, user) : Promise.resolve([]),
      ownedPackIds(db, user?.id),
      sitePhotosOrDefault(db),
      whoForOrDefault(db),
    ]);
    return { packs, posts, continuing: unfinished(plays).slice(0, CONTINUE).map((p) => p.pack), owned, photos, who };
  } catch (e) {
    logFailure("[home] loading failed", e);
    return { packs: [], posts: [], continuing: [], owned: new Set(), photos: defaultSitePhotos(), who: WHO_DEFAULTS };
  }
}

/** How many games in progress Home shows, the latest first; a finished one is not among them (Maria, 23.12). */
const CONTINUE = 6;

/** How many packs "Start with these" shows: one row at full HD. */
const STARTERS = 6;

/** The pack the hero invites to: a free featured pack, else any free pack. */
const freeStarter = (packs: Pack[]) => packs.find((p) => p.featured && p.priceCents === 0) ?? packs.find((p) => p.priceCents === 0);

/** How many featured packs get a slide of their own after the worlds. */
const PACK_SLIDES = 3;

/**
 * The slides of the first screen (19.12): the main message (its button: the free starter pack, else the store), the
 * three worlds, then the packs the owner marked as featured (not the starter, which the first slide already offers).
 */
function heroSlides(locale: Locale, dict: Dict, packs: Pack[], owned: Set<string>, photos: SitePhotos): HeroSlide[] {
  const t = dict.landing;
  const s = t.slides;
  const starter = freeStarter(packs);
  const main: HeroSlide = {
    name: s.main,
    kicker: t.hero.kicker,
    title: t.hero.title,
    lead: t.hero.lead,
    cta: starter
      ? { href: routes.play(locale, starter.slug), label: fill(t.hero.cta, { title: pick(starter.title, locale) }), play: true }
      : { href: routes.store(locale), label: t.hero.ctaStore },
    browse: { href: routes.store(locale), label: t.hero.browse },
    photo: photos["home-hero"],
  };
  const worlds = WORLDS.map(
    (w): HeroSlide => ({
      name: dict.common.worlds[w].title,
      kicker: `${s.world} · ${t.worlds.kicker[w]}`,
      title: dict.common.worlds[w].title,
      lead: s.lead[w],
      cta: { href: routes.world(locale, w), label: s.cta[w] },
      photo: photos[worldPlace(w)],
      red: w === "room",
    }),
  );
  const chosen = packs.filter((p) => p.featured && p.id !== starter?.id).slice(0, PACK_SLIDES);
  const picks = chosen.map(
    (p): HeroSlide => ({
      name: pick(p.title, locale),
      kicker: `${s.pack} · ${dict.common.worlds[WORLD_OF_KIND[p.kind]].title}`,
      title: pick(p.title, locale),
      lead: pick(p.tagline, locale),
      cta: { href: routes.pack(locale, p.slug), label: fill(s.packCta, { price: priceLabel(p, locale, dict.common.price, owned.has(p.id)) }) },
      photo: packPhoto(p),
    }),
  );
  return [main, ...worlds, ...picks];
}

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = localeOr404((await params).locale);
  const dict = getDict(locale);
  const t = dict.landing;
  const { packs, posts, continuing, owned, photos, who } = await loadHome();

  // the owner's featured packs first, then the others, up to one full row on a wide screen (17.12: three left half of it empty)
  const featured = [...packs.filter((p) => p.featured), ...packs.filter((p) => !p.featured)].slice(0, packs.some((p) => p.featured) ? STARTERS : 0);
  const tileTexts = { price: dict.common.price, worlds: dict.common.worlds };
  const counts = Object.fromEntries(WORLDS.map((w) => [w, packs.filter((p) => WORLD_OF_KIND[p.kind] === w).length])) as Record<World, number>;

  return (
    <>
      <Hero
        slides={heroSlides(locale, dict, packs, owned, photos)}
        t={{ label: t.slides.label, pause: t.slides.pause, play: t.slides.play, prev: t.slides.prev, next: t.slides.next, goTo: t.slides.goTo, auto: t.slides.auto }}
      />
      <div className={`sg-page sg-glows ${styles.home}`}>
        <Intro
          text={t.intro.text}
          note={t.intro.note}
          install={{ href: routes.install(locale), label: dict.common.footer.install, hint: t.intro.installHint }}
        />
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

        <WhoFor
          title={pick(who.title, locale)}
          items={WHO_KEYS.map((key) => {
            const start = startPack(who, key, packs);
            return {
              key,
              name: pick(who[key].name, locale),
              text: pick(who[key].text, locale),
              photo: photos[`who-${key}`],
              start: start && { href: routes.pack(locale, start.slug), label: fill(t.whoFor.start, { title: pick(start.title, locale) }) },
            };
          })}
        />

        {featured.length > 0 && (
          <section className={styles.section} aria-labelledby="featured-title">
            <SectionHead id="featured-title" title={t.featured.title} link={{ href: routes.store(locale), label: dict.common.actions.seeAll }} />
            <PackRow packs={featured} locale={locale} t={tileTexts} owned={owned} even />
          </section>
        )}

        {posts.length > 0 && (
          <section className={`sg-glow ${styles.section}`} data-glow="right" aria-labelledby="journal-title">
            <SectionHead id="journal-title" title={dict.journal.title} lead={t.journal.lead} link={{ href: routes.journal(locale), label: t.journal.readAll }} />
            <PostList posts={posts} locale={locale} compact fill />
          </section>
        )}

        <ConsentNote t={t.consent} termsHref={routes.legal(locale, "terms")} />
      </div>
    </>
  );
}
