import { S_PATH } from "@/components/brand/logo";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { answersStyle, fitStyle, glue, textSize } from "@/domain/play/text";
import styles from "./play.module.css";
import { EmojiText } from "@/components/content/emoji-text";

/**
 * The playing card in play: the hero of every player. Mounted with a new `key` for each card, so the deal (the one
 * motion moment of a player) runs once per card. Glass over the pack's photo by default; `variant` "solid" for a
 * this-or-that choice, "photo" (with `photo`) for a surprise.
 */
export function PlayCard({
  eyebrow,
  text,
  foot,
  children,
  variant,
  photo,
  motion = "deal",
  label,
}: {
  eyebrow?: React.ReactNode;
  /** The card's main text, sized by its length. */
  text?: string;
  foot?: React.ReactNode;
  /** Extra content under the text (options, a reveal). */
  children?: React.ReactNode;
  variant?: "solid" | "photo";
  photo?: PhotoSource;
  motion?: "deal" | "flip" | "none";
  /** Screen-reader name of the card. */
  label?: string;
}) {
  const motionClass = motion === "deal" ? styles.deal : motion === "flip" ? styles.flip : "";
  return (
    <article className={`${styles.card} ${motionClass}`} data-variant={variant} aria-label={label}>
      {variant === "photo" && photo && <Photo photo={photo} className={styles.cardPhoto} sizes="360px" />}
      <div className={styles.cardTop}>
        {eyebrow}
        {variant === "photo" && <Flame />}
      </div>
      <div className={styles.cardBody}>
        {text && (
          <p className={styles.cardText} data-size={textSize(text)} style={fitStyle(glue(text))}>
            <EmojiText text={glue(text)} />
          </p>
        )}
        {children}
      </div>
      <div className={styles.cardFoot}>{foot}</div>
    </article>
  );
}

/** The brand's flame, small: the mark on a surprise card. */
export function Flame() {
  return (
    <svg className={styles.flame} viewBox="0 0 104 140" aria-hidden="true">
      <path d={S_PATH} />
    </svg>
  );
}

/**
 * The two options of a choice card, both at one size. Side by side, or one under the other when the row is too narrow
 * for their widest word at a readable size ("Küünlavalgusõhtusöök", or "Сюрпризы" on a small phone); a label still too
 * long for its button is set smaller instead of breaking in the middle. `picked` marks the chosen one (it stays on the
 * card for the partner to see).
 */
export function ChoiceButtons({
  a,
  b,
  onPick,
  picked,
}: {
  a: string;
  b: string;
  onPick: (choice: "a" | "b") => void;
  picked?: "a" | "b" | null;
}) {
  return (
    <div className={styles.choiceButtons} style={answersStyle(a, b)}>
      {(["a", "b"] as const).map((choice) => (
        <button
          key={choice}
          type="button"
          className={`sg-btn ${styles.choice}`}
          onClick={() => onPick(choice)}
          aria-pressed={picked === undefined ? undefined : picked === choice}
          data-main={choice === "a" && picked === undefined ? "" : undefined}
        >
          <span className={styles.choiceLabel}>
            <EmojiText text={choice === "a" ? a : b} />
          </span>
        </button>
      ))}
    </div>
  );
}

/** The back of a card: the pass-the-phone screen and the surprise deck. */
export function CardBack({ title, text, hint, label }: { title?: string; text?: string; hint?: string; label?: string }) {
  return (
    <div className={`${styles.card} ${styles.back}`} role={label ? "img" : undefined} aria-label={label}>
      <div className={styles.backInner}>
        <svg className={styles.backMark} viewBox="0 0 104 140" aria-hidden="true">
          <path d={S_PATH} />
        </svg>
        {title && (
          <p className={styles.backTitle} style={fitStyle(glue(title))}>
            <EmojiText text={glue(title)} />
          </p>
        )}
        {text && (
          <p className={styles.backText}>
            <EmojiText text={text} />
          </p>
        )}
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
