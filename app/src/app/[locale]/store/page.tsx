import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/components/content/metadata";
import { PhotoCard } from "@/components/packs/photo-card";
import { priceLabel } from "@/components/packs/pack-tile";
import { packPhoto } from "@/components/photo/photos";
import { getDb } from "@/db/client";
import { isWorld, WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds, type Pack } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "./_shared/pack-grid";
import styles from "./_shared/store.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).store;
  return pageMetadata({ locale, path: routes.store, title: t.title, description: t.catalogue.lead });
}

type Search = Record<string, string | string[] | undefined>;
/** The store's filters, kept in the address so Back and shared links work. Several intensities can be on at once. */
type Filters = { world?: World; free?: boolean; intensity: number[] };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The filters from the address; anything unknown is ignored. */
function filtersOf(q: Search): Filters {
  const world = one(q.world);
  const levels = (one(q.intensity) ?? "")
    .split(",")
    .map(Number)
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  return {
    world: isWorld(world) ? world : undefined,
    free: one(q.price) === "free" || undefined,
    intensity: [...new Set(levels)].sort(),
  };
}

/** The store's address with some filters changed. */
function storeHref(locale: Locale, f: Filters, change: Partial<Filters>): string {
  const next = { ...f, ...change };
  const q = new URLSearchParams();
  if (next.world) q.set("world", next.world);
  if (next.free) q.set("price", "free");
  if (next.intensity.length) q.set("intensity", next.intensity.join(","));
  const s = q.toString();
  return `${routes.store(locale)}${s ? `?${s}` : ""}`;
}

function matches(p: Pick<Pack, "kind" | "priceCents" | "intensity">, f: Filters): boolean {
  return (!f.world || WORLD_OF_KIND[p.kind] === f.world) && (!f.free || p.priceCents === 0) && (!f.intensity.length || f.intensity.includes(p.intensity));
}

export default async function StorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const f = filtersOf(await searchParams);
  const t = getDict(locale);
  const c = t.store.catalogue;
  const db = getDb();
  const user = await currentUser();
  const [all, owned] = await Promise.all([listPublishedPacks(db), ownedPackIds(db, user?.id)]);
  const packs = all.filter((p) => matches(p, f));
  const filtered = !!(f.world || f.free || f.intensity.length);
  const featured = packs.find((p) => p.featured);
  const worldLabel: Record<World, string> = { questions: t.common.nav.questions, games: t.common.nav.games, room: t.common.nav.room };

  const seg = (label: string, world: World | undefined) => (
    <Link key={world ?? "all"} href={storeHref(locale, f, { world })} aria-current={f.world === world ? "true" : undefined} scroll={false}>
      {label}
    </Link>
  );
  const toggle = (label: string, on: boolean, href: string) => (
    <Link key={label} href={href} className={styles.chip} role="button" aria-pressed={on} scroll={false}>
      {label}
    </Link>
  );

  return (
    <div className="sg-page">
      <div className={styles.titleRow}>
        <h1>{t.store.title}</h1>
        <span className={styles.count} aria-live="polite">
          {fill(c.results, { n: packs.length })}
        </span>
      </div>
      <p className={`sg-lead ${styles.storeLead}`}>{c.lead}</p>

      {featured && (
        <div className={styles.featured}>
          <PhotoCard
            href={routes.pack(locale, featured.slug)}
            photo={packPhoto(featured)}
            kicker={t.common.worlds[WORLD_OF_KIND[featured.kind]].title}
            title={pick(featured.title, locale)}
            sub={pick(featured.tagline, locale)}
            chips={[priceLabel(featured, locale, t.common.price, owned.has(featured.id))]}
            tag={c.featured}
            priority
          />
        </div>
      )}

      <nav className={styles.filters} aria-label={c.filters}>
        <div className={styles.seg} role="group" aria-label={c.world}>
          {seg(c.all, undefined)}
          {WORLDS.map((w) => seg(worldLabel[w], w))}
        </div>
        <div className={styles.scroll}>
          <div className={styles.chips} role="group" aria-label={`${c.price}, ${c.intensity}`}>
            {toggle(c.free, !!f.free, storeHref(locale, f, { free: !f.free || undefined }))}
            <span className={styles.sep} aria-hidden="true" />
            {([1, 2, 3, 4, 5] as const).map((i) => {
              const on = f.intensity.includes(i);
              const intensity = on ? f.intensity.filter((x) => x !== i) : [...f.intensity, i].sort();
              return toggle(t.common.intensity.levels[i], on, storeHref(locale, f, { intensity }));
            })}
          </div>
        </div>
      </nav>

      {packs.length === 0 ? (
        filtered ? (
          <EmptyState text={c.empty} href={routes.store(locale)} cta={c.clear} />
        ) : (
          <EmptyState text={t.store.world.empty} href={routes.home(locale)} cta={t.common.nav.home} />
        )
      ) : (
        <section aria-label={f.world ? t.common.worlds[f.world].title : c.all}>
          <PackGrid packs={packs} locale={locale} t={t.common} owned={owned} />
        </section>
      )}
    </div>
  );
}
