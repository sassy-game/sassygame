import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { mediaUrl } from "@/components/content/format";
import { pageMetadata } from "@/components/content/metadata";
import { Pips } from "@/components/packs/pack-item";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { TryBar } from "@/components/play/try-bar";
import { SiteIcon } from "@/components/site/icons";
import { SubBar, subBarStyles } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import {
  cardsOf,
  contentCounts,
  favouritePackIds,
  getPackBySlug,
  getPlayablePack,
  ownedPackIds,
  scenariosOf,
} from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { toggleFavourite } from "./actions";
import styles from "./pack.module.css";
import { PreviewDeck } from "./preview-deck";

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const pack = await getPackBySlug(getDb(), slug).catch(() => null);
  if (!pack || !isLocale(locale)) return {};
  return pageMetadata({
    locale,
    path: (l) => routes.pack(l, pack.slug),
    title: pick(pack.title, locale),
    description: pick(pack.tagline, locale),
    image: pack.coverKey ? mediaUrl(pack.coverKey) : undefined,
  });
}

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

/** Cards shown in the deck when the whole pack is theirs to play (free or owned). */
const SHOWN_WHEN_OPEN = 3;

/**
 * A pack (direction F): its photo full-bleed with the title in capitals, then the title, tagline, the facts, the
 * description, the deck (which is the free preview) and one primary action. On a phone the price and that action sit in
 * a bar fixed to the bottom, in place of the tab bar.
 */
export default async function PackPage({ params }: { params: Params }) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const db = getDb();
  const user = await currentUser();
  // archived packs stay open to those who bought them
  const pack = await getPlayablePack(db, slug, user);
  if (!pack) notFound();
  const scenarioPack = pack.kind === "scenarios";
  const [owned, favs, counts, items] = await Promise.all([
    ownedPackIds(db, user?.id),
    favouritePackIds(db, user?.id),
    contentCounts(db, [pack]),
    scenarioPack ? scenariosOf(db, pack.id) : cardsOf(db, pack.id),
  ]);
  const n = counts.get(pack.id) ?? 0;

  const t = getDict(locale);
  const s = t.store.pack;
  const world = WORLD_OF_KIND[pack.kind];
  const isOwned = owned.has(pack.id);
  const isFavourite = favs.has(pack.id);
  const free = pack.priceCents === 0;
  const canPlay = isOwned || free;
  const priceText = formatPrice(pack.priceCents, locale);
  const level = t.common.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5];
  const usage = pick(pack.usage, locale);
  const title = pick(pack.title, locale);

  // the deck: free preview cards only (all of a card's text a player would see), or the first few when it is theirs
  const shown = Math.min(
    canPlay ? SHOWN_WHEN_OPEN : Math.max(0, pack.previewCount),
    items.length,
  );
  const faces = items.slice(0, shown).map((it) => {
    if ("steps" in it) return pick(it.title, locale);
    const body = pick(it.body, locale);
    return (
      body ||
      [pick(it.optionA, locale), pick(it.optionB, locale)]
        .filter(Boolean)
        .join(" / ")
    );
  });

  const favForm = (className: string, compact: boolean) => (
    <form action={toggleFavourite} className={className}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="slug" value={pack.slug} />
      <input type="hidden" name="on" value={isFavourite ? "0" : "1"} />
      {compact ? (
        <button
          className={subBarStyles.btn}
          aria-pressed={isFavourite}
          aria-label={s.favouriteAdd}
        >
          <SiteIcon name="heart" filled={isFavourite} />
        </button>
      ) : (
        <button className="sg-btn sg-btn--quiet" aria-pressed={isFavourite}>
          <SiteIcon name="heart" size={18} filled={isFavourite} />
          {isFavourite ? s.favouriteRemove : s.favouriteAdd}
        </button>
      )}
    </form>
  );

  // an admin looking at a pack that is not live yet is trying it ("Proovi läbi"): the page is the buyer's, but its main
  // button plays instead of paying
  const trying = !!user?.isAdmin && pack.status !== "published";
  const primary =
    canPlay || trying ? (
      <Link
        href={routes.play(locale, pack.slug)}
        className="sg-btn sg-btn--primary"
      >
        {t.common.actions.play}
      </Link>
    ) : (
      <Link
        href={routes.checkout(locale, pack.slug)}
        className="sg-btn sg-btn--primary"
      >
        {s.buyPlay}
      </Link>
    );

  return (
    <>
      {trying ? (
        <TryBar locale={locale} editHref={`/admin/packs/${pack.id}`} />
      ) : null}
      <div className={styles.pack}>
        <SubBar
          back={routes.store(locale)}
          backLabel={s.back}
          end={favForm(styles.favCompact, true)}
          overlay
        />
        <header className={styles.hero}>
          <Photo
            photo={packPhoto(pack)}
            className={styles.heroPhoto}
            sizes="(min-width: 900px) 1120px, 100vw"
            priority
          />
          <div className={styles.heroText} aria-hidden="true">
            <span className="sg-kicker">{t.common.worlds[world].title}</span>
            <span
              className={`sg-title ${styles.heroTitle}`}
              data-long={title.length > 14 ? "" : undefined}
            >
              {title}
            </span>
          </div>
        </header>

        <div className={`sg-page ${styles.page}`}>
          <Link href={routes.store(locale)} className={styles.back}>
            <SiteIcon name="back" size={18} /> {s.back}
          </Link>
          <div className={styles.layout}>
            <div className={styles.info}>
              <div className={styles.chips}>
                <span className="sg-chip sg-chip--glass">
                  {t.common.worlds[world].title}
                </span>
                <span className="sg-chip sg-chip--glass">{level}</span>
                {pack.featured && (
                  <span className="sg-chip sg-chip--red">
                    {t.store.catalogue.featured}
                  </span>
                )}
              </div>
              <div className={styles.heading}>
                <h1 className={styles.title}>{title}</h1>
                <p className={styles.tagline}>{pick(pack.tagline, locale)}</p>
              </div>

              <dl className={styles.facts}>
                <div>
                  <dt>{t.common.intensity.label}</dt>
                  <dd>
                    <Pips level={pack.intensity} />
                    {fill(s.level, { level, n: pack.intensity })}
                  </dd>
                </div>
                <div>
                  <dt>{s.inPack}</dt>
                  <dd>{fill(scenarioPack ? s.scenariosN : s.cardsN, { n })}</dd>
                </div>
                {usage && (
                  <div className={styles.wide}>
                    <dt>{s.usage}</dt>
                    <dd>{usage}</dd>
                  </div>
                )}
              </dl>

              <div className={styles.description}>
                {paragraphs(pick(pack.description, locale)).map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </div>

            <div className={styles.side}>
              <PreviewDeck
                cards={faces}
                left={Math.max(0, n - faces.length)}
                locked={!canPlay}
                title={title}
                t={{
                  preview: s.preview,
                  previewHint: s.previewHint,
                  more: s.more,
                  locked: s.locked,
                }}
              />
              <div className={styles.buy}>
                <span className={styles.buyPrice}>
                  <b>
                    {isOwned
                      ? t.common.price.owned
                      : free
                        ? t.common.price.free
                        : priceText}
                  </b>
                  {!canPlay && <small>{s.payOnce}</small>}
                </span>
                {primary}
                {!canPlay && pack.previewCount > 0 && (
                  <Link
                    href={routes.play(locale, pack.slug)}
                    className={`sg-btn sg-btn--ghost ${styles.desktopOnly}`}
                  >
                    {t.common.actions.tryFree}
                  </Link>
                )}
              </div>
              {favForm(styles.fav, false)}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
