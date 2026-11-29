import { S_PATH } from "@/components/brand/logo";
import { textSize } from "@/domain/play/text";
import styles from "./play.module.css";

/**
 * The playing card in play: the hero of every player. Mounted with a new `key` for each card, so the deal (the one
 * motion moment of a player) runs once per card. `variant`: "surprise" is a this-or-that surprise card.
 */
export function PlayCard({
  eyebrow,
  text,
  foot,
  children,
  variant,
  motion = "deal",
  label,
}: {
  eyebrow?: React.ReactNode;
  /** The card's main text, in the display font, sized by its length. */
  text?: string;
  foot?: React.ReactNode;
  /** Extra content under the text (options, a reveal). */
  children?: React.ReactNode;
  variant?: "surprise";
  motion?: "deal" | "flip" | "none";
  /** Screen-reader name of the card. */
  label?: string;
}) {
  const motionClass = motion === "deal" ? styles.deal : motion === "flip" ? styles.flip : "";
  return (
    <article className={`sg-card ${styles.card} ${motionClass}`} data-variant={variant} aria-label={label}>
      <div className={styles.cardTop}>{eyebrow}</div>
      <div className={styles.cardBody}>
        {text && (
          <p className={styles.cardText} data-size={textSize(text)}>
            {text}
          </p>
        )}
        {children}
      </div>
      <div className={styles.cardFoot}>{foot}</div>
    </article>
  );
}

/** The back of a card: the pass-the-phone screen and the surprise deck. */
export function CardBack({ title, text, hint, label }: { title?: string; text?: string; hint?: string; label?: string }) {
  return (
    <div className={`sg-card ${styles.card} ${styles.back}`} role={label ? "img" : undefined} aria-label={label}>
      <div className={styles.backInner}>
        <svg className={styles.backMark} viewBox="0 0 104 140" aria-hidden="true">
          <path d={S_PATH} />
        </svg>
        {title && <p className={styles.backTitle}>{title}</p>}
        {text && <p className={styles.backText}>{text}</p>}
        {hint && <p className={styles.backHint}>{hint}</p>}
      </div>
    </div>
  );
}

/** The level of a card as five dots (light → deep). */
export function LevelDots({ level }: { level: number }) {
  return (
    <span className={styles.dots} aria-hidden="true">
      {[1, 2, 3, 4, 5].map((i) => (
        <i key={i} data-on={i <= level ? "" : undefined} />
      ))}
    </span>
  );
}
