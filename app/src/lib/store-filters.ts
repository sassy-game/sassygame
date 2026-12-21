import { isWorld, WORLD_OF_KIND, type PackKind, type World } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import { routes } from "./routes";

// The store's address (19.12, the owner's note: the store by worlds). No `world`: the store front (best sellers, then
// the worlds). `world=questions|games|room`: one world's packs; `world=all`: every pack. Then one spice step at a time
// (`intensity=1..5`) and free only (`price=free`). Kept in the address so Back and shared links work. A world's own page
// (/questions, /games, /room) takes the same two (Maria, 20.12: the same filter on every world page).

export type StoreView = World | "all";
export type StoreFilters = { view?: StoreView; free?: boolean; level?: number };
export type StoreSearch = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The filters from the address; anything unknown is ignored. An old link with several steps ("1,3") keeps the first. */
export function storeFiltersOf(q: StoreSearch): StoreFilters {
  const world = one(q.world);
  const level = Number((one(q.intensity) ?? "").split(",")[0]);
  return {
    view: world === "all" ? "all" : isWorld(world) ? world : undefined,
    free: one(q.price) === "free" || undefined,
    level: Number.isInteger(level) && level >= 1 && level <= 5 ? level : undefined,
  };
}

/** The address's query for some filters ("" or "?…"). */
function query(f: StoreFilters): string {
  const q = new URLSearchParams();
  if (f.view) q.set("world", f.view);
  if (f.free) q.set("price", "free");
  if (f.level) q.set("intensity", String(f.level));
  const s = q.toString();
  return s ? `?${s}` : "";
}

/** The store's address with some filters changed. */
export const storeHref = (locale: Locale, f: StoreFilters, change: Partial<StoreFilters> = {}): string =>
  `${routes.store(locale)}${query({ ...f, ...change })}`;

/** A world's own page with the spice and price filters changed. */
export const worldHref = (locale: Locale, world: World, f: StoreFilters, change: Partial<StoreFilters> = {}): string =>
  `${routes.world(locale, world)}${query({ ...f, ...change, view: undefined })}`;

type Filterable = { kind: PackKind; priceCents: number; intensity: number };

/** A pack in the chosen view (a world or all), before the spice and price filters. */
export const inView = (p: Pick<Filterable, "kind">, view: StoreView | undefined): boolean => !view || view === "all" || WORLD_OF_KIND[p.kind] === view;

export const matchesStore = (p: Filterable, f: StoreFilters): boolean =>
  inView(p, f.view) && (!f.free || p.priceCents === 0) && (!f.level || p.intensity === f.level);

/** The spice steps that have at least one pack, lowest first: the filter offers only those (no step leads to nothing). */
export const levelsOf = (packs: Pick<Filterable, "intensity">[]): number[] =>
  [...new Set(packs.map((p) => p.intensity))].filter((n) => n >= 1 && n <= 5).sort((a, b) => a - b);

/** Whether the spice filter has anything to offer: two steps or more, or free and paid packs both. */
export const hasSpiceFilter = (packs: Pick<Filterable, "intensity" | "priceCents">[], f: Pick<StoreFilters, "level" | "free">): boolean =>
  levelsOf(f.level ? [...packs, { intensity: f.level }] : packs).length > 1 ||
  (packs.some((p) => p.priceCents === 0) && packs.some((p) => p.priceCents > 0)) ||
  !!f.free;
