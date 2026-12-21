import Link from "next/link";
import { Pips } from "@/components/packs/pack-item";
import { fill, type Dict } from "@/i18n/dict";
import { levelsOf, type StoreFilters } from "@/lib/store-filters";
import styles from "./store.module.css";

type Spice = Pick<StoreFilters, "level" | "free">;
type Filterable = { intensity: number; priceCents: number };

/**
 * "How spicy?": All, the spice steps that have packs, then Free (where there are free and paid packs both). One step at a
 * time; a tap on the chosen one lets it go. The choice is in the address (`href`), so Back and shared links work. The
 * same filter on the store's shelves and on every world's page (Maria, 20.12), there even when a world's packs are all
 * one step (Maria, 21.12: the Game Room too), so the three look alike and the step shows.
 */
export function SpiceFilter({
  packs,
  f,
  shown,
  href,
  t,
  levels: names,
  packsWord,
}: {
  /** the packs before the filter */
  packs: Filterable[];
  f: Spice;
  /** how many the filter leaves */
  shown: number;
  href: (change: Spice) => string;
  t: Pick<Dict["store"]["catalogue"], "filters" | "spice" | "shown" | "all" | "free" | "clear">;
  levels: Dict["common"]["intensity"]["levels"];
  packsWord: (n: number) => string;
}) {
  const levels = levelsOf(f.level ? [...packs, { intensity: f.level }] : packs);
  const showFree = (packs.some((p) => p.priceCents === 0) && packs.some((p) => p.priceCents > 0)) || !!f.free;
  const filtered = !!(f.level || f.free);
  if (levels.length === 0 && !showFree) return null;
  const toggle = (key: string, label: React.ReactNode, on: boolean, to: string) => (
    <Link key={key} href={to} className={styles.chip} role="button" aria-pressed={on} scroll={false}>
      {label}
    </Link>
  );

  return (
    <nav className={styles.spice} aria-label={t.filters}>
      <div className={styles.spiceHead}>
        <span id="spice-label" className={styles.spiceLabel}>
          {t.spice}
        </span>
        <span className={styles.count} aria-live="polite">
          {filtered ? fill(t.shown, { n: shown, total: packs.length }) : packsWord(packs.length)}
          {filtered ? (
            <Link href={href({})} className={styles.clear} scroll={false}>
              {t.clear}
            </Link>
          ) : null}
        </span>
      </div>
      <div className={styles.scroll}>
        <div className={styles.chips} role="group" aria-labelledby="spice-label">
          {levels.length > 0 && toggle("all", t.all, !f.level, href({ free: f.free }))}
          {levels.length > 0 &&
            levels.map((l) =>
              toggle(
                `l${l}`,
                <>
                  <Pips level={l} />
                  {names[l as 1 | 2 | 3 | 4 | 5]}
                </>,
                f.level === l,
                href({ free: f.free, level: f.level === l ? undefined : l }),
              ),
            )}
          {levels.length > 0 && showFree ? <span className={styles.sep} aria-hidden="true" /> : null}
          {showFree && toggle("free", t.free, !!f.free, href({ level: f.level, free: !f.free || undefined }))}
        </div>
      </div>
    </nav>
  );
}
