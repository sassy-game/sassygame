import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { PlayCard } from "@/components/play/play-card";
import play from "@/components/play/play.module.css";
import { hasOptions, type PlayCard as Card } from "@/domain/play/cards";
import styles from "./admin.module.css";

/**
 * "Nii näeb mängija" (admin-f.md 4.7): a card as the player shows it, F's glass card over the pack's photo, in F's
 * night whatever the admin's theme. The page's first card, as it was when the page was opened.
 */
export function PlayerPreview({ photo, card }: { photo: PhotoSource; card: Card }) {
  const choice = hasOptions(card);
  return (
    <figure className={styles.playerLook}>
      <figcaption className={styles.hint}>Esimene kaart, nagu mängija seda näeb</figcaption>
      <div className={`${styles.night} ${styles.playerFrame}`}>
        <Photo photo={photo} className={styles.playerPhoto} sizes="360px" />
        {choice ? (
          <PlayCard motion="none" variant="solid" eyebrow={card.body ? <span className={play.lead}>{card.body}</span> : undefined}>
            <span className={play.options}>
              <span className={play.optionText}>{card.a}</span>
              <span className={play.or}>või</span>
              <span className={play.optionText}>{card.b}</span>
            </span>
          </PlayCard>
        ) : (
          <PlayCard motion="none" text={card.body} />
        )}
      </div>
    </figure>
  );
}
