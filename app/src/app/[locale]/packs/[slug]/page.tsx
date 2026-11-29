import { and, count, eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, type Q } from "@/db/client";
import { cards, scenarios } from "@/db/schema";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { favouritePackIds, getPackBySlug, getPlayablePack, ownedPackIds, scenarioReady, type Pack } from "@/domain/packs";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { toggleFavourite } from "./actions";
import styles from "./pack.module.css";

type Params = Promise<{ locale: string; slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { locale, slug } = await params;
  const pack = await getPackBySlug(getDb(), slug).catch(() => null);
  if (!pack || !isLocale(locale)) return {};
  return { title: pick(pack.title, locale), description: pick(pack.tagline, locale) };
}

/** How many cards (or, for a GAME ROOM collection, scenarios) the pack holds. */
async function contentCount(db: Q, pack: Pack): Promise<number> {
  const [row] =
    pack.kind === "scenarios"
      ? await db.select({ n: count() }).from(scenarios).where(and(eq(scenarios.packId, pack.id), scenarioReady))
      : await db.select({ n: count() }).from(cards).where(eq(cards.packId, pack.id));
  return row?.n ?? 0;
}

const paragraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

export default async function PackPage({ params }: { params: Params }) {
  const { slug } = await params;
  const locale = await pageLocale(params);
  const db = getDb();
  const user = await currentUser();
  // archived packs stay open to those who bought them
  const pack = await getPlayablePack(db, slug, user);
  if (!pack) notFound();
  const [owned, favs, n] = await Promise.all([ownedPackIds(db, user?.id), favouritePackIds(db, user?.id), contentCount(db, pack)]);

  const t = getDict(locale);
  const s = t.store.pack;
  const world = WORLD_OF_KIND[pack.kind];
  const isOwned = owned.has(pack.id);
  const isFavourite = favs.has(pack.id);
  const free = pack.priceCents === 0;
  const canPlay = isOwned || free;
  const priceText = formatPrice(pack.priceCents, locale);
  const price = isOwned ? t.common.price.owned : free ? t.common.price.free : priceText;
  const level = t.common.intensity.levels[pack.intensity as 1 | 2 | 3 | 4 | 5];
  const kindLabel = world === "games" ? t.store.kinds[pack.kind as keyof typeof t.store.kinds] : t.common.worlds[world].title;
  const usage = pick(pack.usage, locale);

  return (
    <div className="sg-page" data-world={world} style={pack.accent ? ({ "--accent": pack.accent } as React.CSSProperties) : undefined}>
      <Link href={routes.store(locale)} className={styles.back}>
        <span aria-hidden="true">←</span> {s.back}
      </Link>
      <div className={styles.hero}>
        <div className={`sg-card ${styles.cover}`}>
          <div className={styles.coverTop}>
            <span className="sg-chip sg-chip--accent">{kindLabel}</span>
            <span className="sg-chip">{fill(pack.kind === "scenarios" ? s.scenarios : s.cards, { n })}</span>
          </div>
          <div className={styles.coverBody}>
            <h1 className={styles.title}>{pick(pack.title, locale)}</h1>
            <p className={styles.tagline}>{pick(pack.tagline, locale)}</p>
          </div>
        </div>

        <div>
          <p className={styles.price}>{price}</p>
          <div className={styles.description}>
            {paragraphs(pick(pack.description, locale)).map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>

          <dl className={styles.facts}>
            {usage && (
              <div className={styles.fact}>
                <dt>{s.usage}</dt>
                <dd>{usage}</dd>
              </div>
            )}
            <div className={styles.fact}>
              <dt>{t.common.intensity.label}</dt>
              <dd>
                <span className={styles.dots} aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <i key={i} data-on={i <= pack.intensity ? "" : undefined} />
                  ))}
                </span>
                {level}
              </dd>
            </div>
          </dl>

          <div className={styles.actions}>
            {canPlay ? (
              <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--primary">
                {t.common.actions.play}
              </Link>
            ) : (
              <>
                <Link href={routes.checkout(locale, pack.slug)} className="sg-btn sg-btn--primary">
                  {fill(s.buy, { price: priceText })}
                </Link>
                {pack.previewCount > 0 && (
                  <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--ghost">
                    {t.common.actions.tryFree}
                  </Link>
                )}
              </>
            )}
          </div>
          {isOwned && !free && <p className={`sg-muted ${styles.note}`}>{s.ownedNote}</p>}
          {!canPlay && pack.previewCount > 0 && <p className={`sg-muted ${styles.note}`}>{s.previewNote}</p>}

          <form action={toggleFavourite} className={styles.fav}>
            <input type="hidden" name="locale" value={locale} />
            <input type="hidden" name="slug" value={pack.slug} />
            <input type="hidden" name="on" value={isFavourite ? "0" : "1"} />
            <button className="sg-btn sg-btn--quiet">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                <path
                  d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
                  fill={isFavourite ? "currentColor" : "none"}
                  stroke="currentColor"
                  strokeWidth="1.6"
                  strokeLinejoin="round"
                />
              </svg>
              {isFavourite ? s.favouriteRemove : s.favouriteAdd}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
