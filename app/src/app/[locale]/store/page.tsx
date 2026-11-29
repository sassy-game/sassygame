import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { isWorld, WORLD_OF_KIND, WORLDS, type World } from "@/domain/game-kinds";
import { listPublishedPacks, ownedPackIds } from "@/domain/packs";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { EmptyState, PackGrid } from "./_shared/pack-grid";
import styles from "./_shared/store.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = getDict(isLocale(locale) ? locale : "et").store;
  return { title: t.title, description: t.catalogue.lead };
}

type Search = Record<string, string | string[] | undefined>;
type Filters = { world?: World; price?: "free" | "paid"; intensity?: number };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The filters from the address; anything unknown is ignored. */
function filtersOf(q: Search): Filters {
  const world = one(q.world);
  const price = one(q.price);
  const intensity = Number(one(q.intensity));
  return {
    world: isWorld(world) ? world : undefined,
    price: price === "free" || price === "paid" ? price : undefined,
    intensity: Number.isInteger(intensity) && intensity >= 1 && intensity <= 5 ? intensity : undefined,
  };
}

/** The store's address with one filter changed (undefined removes it). */
function hrefWith(locale: Locale, f: Filters, change: Partial<Filters>): string {
  const next = { ...f, ...change };
  const q = new URLSearchParams();
  if (next.world) q.set("world", next.world);
  if (next.price) q.set("price", next.price);
  if (next.intensity) q.set("intensity", String(next.intensity));
  const s = q.toString();
  return `${routes.store(locale)}${s ? `?${s}` : ""}`;
}

export default async function StorePage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const f = filtersOf(await searchParams);
  const t = getDict(locale);
  const c = t.store.catalogue;
  const db = getDb();
  const user = await currentUser();
  const [all, owned] = await Promise.all([listPublishedPacks(db), ownedPackIds(db, user?.id)]);
  const packs = all.filter(
    (p) =>
      (!f.world || WORLD_OF_KIND[p.kind] === f.world) &&
      (!f.price || (f.price === "free") === (p.priceCents === 0)) &&
      (!f.intensity || p.intensity === f.intensity),
  );
  const filtered = !!(f.world || f.price || f.intensity);

  const chip = (label: string, href: string, current: boolean, world?: World) => (
    <Link key={href} href={href} className={styles.chip} aria-current={current ? "true" : undefined} data-world={world} scroll={false}>
      {label}
    </Link>
  );

  return (
    <div className="sg-page">
      <header className={styles.head}>
        <h1>{t.store.title}</h1>
        <p className="sg-lead">{c.lead}</p>
      </header>

      <nav className={styles.filters} aria-label={c.filters}>
        <div className={styles.filterRow} role="group" aria-labelledby="f-world">
          <span id="f-world" className={styles.filterLabel}>{c.world}</span>
          {chip(c.all, hrefWith(locale, f, { world: undefined }), !f.world)}
          {WORLDS.map((w) => chip(t.common.worlds[w].title, hrefWith(locale, f, { world: w }), f.world === w, w))}
        </div>
        <div className={styles.filterRow} role="group" aria-labelledby="f-price">
          <span id="f-price" className={styles.filterLabel}>{c.price}</span>
          {chip(c.all, hrefWith(locale, f, { price: undefined }), !f.price)}
          {chip(c.free, hrefWith(locale, f, { price: "free" }), f.price === "free")}
          {chip(c.paid, hrefWith(locale, f, { price: "paid" }), f.price === "paid")}
        </div>
        <div className={styles.filterRow} role="group" aria-labelledby="f-intensity">
          <span id="f-intensity" className={styles.filterLabel}>{c.intensity}</span>
          {chip(c.all, hrefWith(locale, f, { intensity: undefined }), !f.intensity)}
          {([1, 2, 3, 4, 5] as const).map((i) => chip(t.common.intensity.levels[i], hrefWith(locale, f, { intensity: i }), f.intensity === i))}
        </div>
      </nav>

      <p className={styles.count} aria-live="polite">
        {fill(c.results, { n: packs.length })}
      </p>
      {packs.length > 0 ? (
        <PackGrid packs={packs} locale={locale} t={t.common} owned={owned} />
      ) : filtered ? (
        <EmptyState text={c.empty} href={routes.store(locale)} cta={c.clear} />
      ) : (
        <EmptyState text={t.store.world.empty} href={routes.home(locale)} cta={t.common.nav.home} />
      )}
    </div>
  );
}
