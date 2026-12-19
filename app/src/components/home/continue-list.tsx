import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import { packPhoto } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import type { Pack } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import styles from "./continue-list.module.css";
import { EmojiText } from "@/components/content/emoji-text";

/** "Continue where you left off" (direction F): a row per pack with its photo, its world and a round red play button. */
export function ContinueList({ packs, locale, worlds }: { packs: Pack[]; locale: Locale; worlds: Dict["common"]["worlds"] }) {
  return (
    <ul className={styles.list}>
      {packs.map((pack) => (
        <li key={pack.id}>
          <Link href={routes.play(locale, pack.slug)} className={styles.row}>
            <Photo photo={packPhoto(pack)} className={styles.thumb} sizes="64px" />
            <span className={styles.text}>
              <b><EmojiText text={pick(pack.title, locale)} /></b>
              <span>{worlds[WORLD_OF_KIND[pack.kind]].title}</span>
            </span>
            <span className={styles.play} aria-hidden="true">
              <SiteIcon name="play" filled size={20} />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
