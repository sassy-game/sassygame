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
import { BundleLine } from "@/components/store/bundle";
import { UnderBar } from "@/components/site/under-bar";
import { getDb } from "@/db/client";
import { bundleOffer, pickable } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import {
  cardsOf,
  contentCounts,
  favouritePackIds,
  getPackBySlug,
  getPlayablePack,
  ownedPackIds,
} from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { averageText, publicScore } from "@/domain/ratings";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { toggleFavourite } from "./actions";
import { BuyBar } from "./buy-bar";
import styles from "./pack.module.css";
import { PreviewDeck } from "./preview-deck";
import { EmojiText } from "@/components/content/emoji-text";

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
 * A pack (direction F, in the order of design option B since 19.12, the owner's note): its photo full-bleed, fading
 * into the page, and over its foot the world, the title in capitals (once), the tagline and one line of facts; right
 * under them the main action ("Buy for €6.90", or Play when it is theirs), "Try N cards for free" and "Give", then the
 * description and the deck (the free preview; a scenario pack has none). On a phone a bar with the price and the main action comes up from the
 * bottom once those buttons have scrolled away (BuyBar).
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
  const [owned, favs, counts, items, score, offer] = await Promise.all([
    ownedPackIds(db, user?.id),
    favouritePackIds(db, user?.id),
    contentCounts(db, [pack]),
    // a scenario pack has no cards, so no deck to show (Maria, 30.12)
    scenarioPack ? [] : cardsOf(db, pack.id),
    publicScore(db, pack.id),
    // the bundle's line under the buy button; without it if the offer cannot be read
    bundleOffer(db, user?.id).catch(() => null),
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
  const playable = canPlay || trying;
  const href = playable ? routes.play(locale, pack.slug) : routes.checkout(locale, pack.slug);
  const tryable = !playable && pack.previewCount > 0;
  // for sale to someone else too, whether or not this person has it
  const giveable = !free && pack.status === "published";
  const tryLabel =
    !scenarioPack && pack.previewCount > 1 ? fill(s.tryN, { n: pack.previewCount }) : t.common.actions.tryFree;
  const countWords = scenarioPack ? s.scenariosN : s.cardsN;
  const countText = n === 1 ? countWords.one : fill(countWords.many, { n });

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
          menu={locale}
          overlay
        />
        <div className={styles.hero}>
          <Photo
            photo={packPhoto(pack)}
            className={styles.heroPhoto}
            sizes="100vw"
            priority
          />
        </div>

        <div className={`sg-page ${styles.page}`}>
          <div className={`sg-glows ${styles.layout}`} data-one={scenarioPack ? "" : undefined}>
            <div className={`sg-glow ${styles.info}`}>
              <UnderBar />
              <Link href={routes.store(locale)} className={styles.back}>
                <SiteIcon name="back" size={18} /> {s.back}
              </Link>
              <div className={styles.heading}>
                <span className="sg-kicker">{t.common.worlds[world].title}</span>
                <h1
                  className={`sg-title ${styles.title}`}
                  data-long={title.length > 14 ? "" : undefined}
                >
                  <EmojiText text={title} />
                </h1>
                <p className={styles.tagline}>
                  <EmojiText text={pick(pack.tagline, locale)} />
                </p>
              </div>

              <p className={styles.meta}>
                <span>
                  <Pips level={pack.intensity} />
                  <span className="sg-visually-hidden">{t.common.intensity.label}: </span>
                  {level}
                </span>
                {usage && <span>{usage}</span>}
                <span>{countText}</span>
                {score && (
                  <span className={styles.score}>
                    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                      <path d="M12 3.2l2.66 5.39 5.95.87-4.3 4.2 1.01 5.92L12 16.78 6.68 19.58l1.01-5.92-4.3-4.2 5.95-.87z" />
                    </svg>
                    <span className="sg-visually-hidden">{fill(s.scoreLabel, { avg: averageText(score.average, locale), n: score.count })}</span>
                    <span aria-hidden="true">{fill(s.score, { avg: averageText(score.average, locale), n: score.count })}</span>
                  </span>
                )}
              </p>

              <div className={styles.actions} id="pack-actions">
                <Link href={href} className="sg-btn sg-btn--primary">
                  {playable ? t.common.actions.play : fill(s.buyFor, { price: priceText })}
                </Link>
                {(tryable || giveable) && (
                  <div className={styles.second}>
                    {tryable && (
                      <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--ghost">
                        {tryLabel}
                      </Link>
                    )}
                    {giveable && (
                      <Link href={routes.givePack(locale, pack.slug)} className="sg-btn sg-btn--ghost">
                        <SiteIcon name="gift" size={20} />
                        {s.give}
                      </Link>
                    )}
                  </div>
                )}
                {favForm(styles.fav, false)}
              </div>
              {isOwned ? (
                <p className={styles.note}>{s.ownedNote}</p>
              ) : !free ? (
                <p className={styles.note}>{s.staysYours}</p>
              ) : null}
              {!playable && offer && pickable(offer, pack.id) && <BundleLine offer={offer} pack={pack} locale={locale} t={t} />}

              <div className={styles.description}>
                {paragraphs(pick(pack.description, locale)).map((p, i) => (
                  <p key={i}>
                    <EmojiText text={p} />
                  </p>
                ))}
              </div>
            </div>

            {!scenarioPack && (
              <div className={`sg-glow ${styles.side}`} data-glow="right">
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
              </div>
            )}
          </div>
        </div>

        <BuyBar watch="pack-actions">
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
          <Link href={href} className="sg-btn sg-btn--primary">
            {playable ? t.common.actions.play : s.buyPlay}
          </Link>
        </BuyBar>
      </div>
    </>
  );
}
