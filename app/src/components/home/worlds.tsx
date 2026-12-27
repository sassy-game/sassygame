import { PhotoCard } from "@/components/packs/photo-card";
import type { PhotoSource } from "@/components/photo/photos";
import { WORLDS, type World } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import { fill, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import styles from "./worlds.module.css";

/**
 * The three worlds as photo cards (direction F): kicker, name, tagline, the number of packs. Side by side and tall; on a
 * phone three wide bands, all in view together (Maria, 27.12). Photos: admin, Pildid.
 */
export function Worlds({
  locale,
  title,
  lead,
  worlds,
  t,
  counts,
  photos,
}: {
  locale: Locale;
  title: string;
  lead: string;
  worlds: Dict["common"]["worlds"];
  t: Pick<Dict["landing"]["worlds"], "kicker" | "packs">;
  counts: Record<World, number>;
  photos: Record<World, PhotoSource>;
}) {
  const packs = (n: number) => (n === 1 ? t.packs.one : fill(t.packs.many, { n }));
  return (
    <section className={`sg-glow ${styles.section}`} data-glow="right" aria-labelledby="worlds-title">
      <header className={styles.head}>
        <h2 id="worlds-title">{title}</h2>
        <p className={styles.lead}>{lead}</p>
      </header>
      <ul className={styles.grid}>
        {WORLDS.map((w, i) => (
          <li key={w}>
            <PhotoCard
              href={routes.world(locale, w)}
              photo={photos[w]}
              kicker={t.kicker[w]}
              title={worlds[w].title}
              sub={worlds[w].tagline}
              chips={counts[w] > 0 ? [packs(counts[w])] : []}
              size="xl"
              priority={i === 0}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
