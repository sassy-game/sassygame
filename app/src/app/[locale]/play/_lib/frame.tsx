import { Photo } from "@/components/photo/photo";
import { packPhoto, type PhotoSource } from "@/components/photo/photos";
import styles from "@/components/play/play.module.css";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Pack } from "@/domain/packs";

/**
 * The ground of every player (direction F): the pack's photo (or the scenario's), dimmed and fixed behind the screen, so
 * the glass card in play takes its colour from it. The pack's own accent colour is not used: F has one red.
 */
export function PackWorld({
  pack,
  photo,
  ground = "dim",
  children,
}: {
  pack: Pick<Pack, "slug" | "kind" | "coverKey">;
  /** A scenario's photo in place of the pack's. */
  photo?: PhotoSource;
  /** "dim": the photo fixed behind a player. "hero": at full strength at the top, fading into black (a collection). */
  ground?: "dim" | "hero";
  children: React.ReactNode;
}) {
  return (
    <div className={styles.world} data-world={WORLD_OF_KIND[pack.kind]} data-ground={ground}>
      <Photo photo={photo ?? packPhoto(pack)} className={styles.backdrop} sizes="100vw" priority />
      {children}
    </div>
  );
}
