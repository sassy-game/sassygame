import { isWorld, WORLD_OF_KIND, type PackKind, type World } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import { routes } from "./routes";

// The store's address (19.12, the owner's note: the store by worlds). No `world`: the store front (best sellers, then
// the worlds). `world=questions|games|room`: one world's packs; `world=all`: every pack. Then one spice step at a time
// (`intensity=1..5`) and free only (`price=free`). Kept in the address so Back and shared links work.

export type StoreView = World | "all";
export type StoreFilters = { view?: StoreView; free?: boolean; level?: number };
type Search = Record<string, string | string[] | undefined>;

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** The filters from the address; anything unknown is ignored. An old link with several steps ("1,3") keeps the first. */
export function storeFiltersOf(q: Search): StoreFilters {
  const world = one(q.world);
  const level = Number((one(q.intensity) ?? "").split(",")[0]);
  return {
    view: world === "all" ? "all" : isWorld(world) ? world : undefined,
    free: one(q.price) === "free" || undefined,
    level: Number.isInteger(level) && level >= 1 && level <= 5 ? level : undefined,
  };
}

/** The store's address with some filters changed. */
export function storeHref(locale: Locale, f: StoreFilters, change: Partial<StoreFilters> = {}): string {
  const next = { ...f, ...change };
  const q = new URLSearchParams();
  if (next.view) q.set("world", next.view);
  if (next.free) q.set("price", "free");
  if (next.level) q.set("intensity", String(next.level));
  const s = q.toString();
  return `${routes.store(locale)}${s ? `?${s}` : ""}`;
}

type Filterable = { kind: PackKind; priceCents: number; intensity: number };

/** A pack in the chosen view (a world or all), before the spice and price filters. */
export const inView = (p: Pick<Filterable, "kind">, view: StoreView | undefined): boolean => !view || view === "all" || WORLD_OF_KIND[p.kind] === view;

export const matchesStore = (p: Filterable, f: StoreFilters): boolean =>
  inView(p, f.view) && (!f.free || p.priceCents === 0) && (!f.level || p.intensity === f.level);

/** The spice steps that have at least one pack, lowest first: the filter offers only those (no step leads to nothing). */
export const levelsOf = (packs: Pick<Filterable, "intensity">[]): number[] =>
  [...new Set(packs.map((p) => p.intensity))].filter((n) => n >= 1 && n <= 5).sort((a, b) => a - b);
