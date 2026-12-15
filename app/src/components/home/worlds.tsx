import { PhotoCard } from "@/components/packs/photo-card";
import { photo, WORLD_CARD } from "@/components/photo/photos";
import { WORLDS, type World } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import { fill, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import styles from "./worlds.module.css";

/** The three worlds as photo cards (direction F): kicker, name, tagline, the number of packs. */
export function Worlds({
  locale,
  title,
  worlds,
  t,
  counts,
}: {
  locale: Locale;
  title: string;
  worlds: Dict["common"]["worlds"];
  t: Pick<Dict["landing"]["worlds"], "kicker" | "packs">;
  counts: Record<World, number>;
}) {
  const packs = (n: number) => (n === 1 ? t.packs.one : fill(t.packs.many, { n }));
  return (
    <section className={styles.section} aria-labelledby="worlds-title">
      <h2 id="worlds-title" className="sg-visually-hidden">
        {title}
      </h2>
      <ul className={styles.grid}>
        {WORLDS.map((w, i) => (
          <li key={w}>
            <PhotoCard
              href={routes.world(locale, w)}
              photo={photo(WORLD_CARD[w])}
              kicker={t.kicker[w]}
              title={worlds[w].title}
              sub={worlds[w].tagline}
              chips={counts[w] > 0 ? [packs(counts[w])] : []}
              size="l"
              priority={i === 0}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
