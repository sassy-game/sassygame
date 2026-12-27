import { S_PATH } from "@/components/brand/logo";
import { deckMode, type PlayCard as Card } from "@/domain/play/cards";
import { fitStyle, glue, textSize } from "@/domain/play/text";
import { EdgeLight } from "./edge-light";
import styles from "./play.module.css";
import type { GameTexts } from "./texts";
import { EmojiText } from "@/components/content/emoji-text";

/**
 * The playing card in play: the hero of every player. Mounted with a new `key` for each card, so the deal (the one
 * motion moment of a player) runs once per card. Glass over the pack's photo, a small light on its edge; `variant` "deed" for a red deed card
 * (CHALLENGES), which comes face down and turns over (`motion` "turn") when Next brings it.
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
  /** The card's main text, sized by its length. */
  text?: string;
  foot?: React.ReactNode;
  /** Extra content under the text (the two options). */
  children?: React.ReactNode;
  variant?: "deed";
  motion?: "deal" | "turn" | "none";
  /** Screen-reader name of the card. */
  label?: string;
}) {
  const motionClass = motion === "deal" ? styles.deal : motion === "turn" ? styles.turnOver : "";
  return (
    <article className={`${styles.card} ${motionClass}`} data-variant={variant} data-lit={variant ? undefined : ""} aria-label={label}>
      {!variant && <EdgeLight />}
      {motion === "turn" && (
        <span className={styles.cardBack} aria-hidden="true">
          <Flame />
        </span>
      )}
      <div className={styles.cardTop}>{eyebrow}</div>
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

/** The brand's flame, small: the mark on a deed card. */
export function Flame() {
  return (
    <svg className={styles.flame} viewBox="0 0 104 140" aria-hidden="true">
      <path d={S_PATH} />
    </svg>
  );
}

/** The two sides of a choice, one under the other: read out and talked over, nothing to press (Maria, 20.12). */
export function Options({ a, b, or }: { a: string; b: string; or: string }) {
  return (
    <div className={styles.options}>
      <p className={styles.option}>
        <b aria-hidden="true">A</b>
        <span>
          <EmojiText text={a} />
        </span>
      </p>
      <span className={styles.optionOr}>{or}</span>
      <p className={styles.option}>
        <b aria-hidden="true">B</b>
        <span>
          <EmojiText text={b} />
        </span>
      </p>
    </div>
  );
}

/**
 * A CHALLENGES card the way it plays (domain/play/cards.ts, deckMode): a question, a choice of A or B, or a red deed
 * card, plain or with two options. `turn`: a deed card comes face down and turns over (Next brought it).
 */
export function DeckCard({ card, t, turn = false, still = false }: { card: Card; t: GameTexts["deck"]; turn?: boolean; still?: boolean }) {
  const mode = deckMode(card);
  const eyebrow = (text: string, deed = false) => (
    <span className={styles.kick}>
      {deed && <Flame />}
      {text}
    </span>
  );
  if (mode === "question") return <PlayCard motion={still ? "none" : "deal"} eyebrow={eyebrow(t.question)} text={card.body} />;
  if (mode === "choice") {
    return (
      <PlayCard motion={still ? "none" : "deal"} eyebrow={eyebrow(t.choice)} text={card.body || undefined} foot={t.choiceFoot}>
        <Options a={card.a} b={card.b} or={t.or} />
      </PlayCard>
    );
  }
  const motion = still ? "none" : turn ? "turn" : "deal";
  if (mode === "deedChoice") {
    return (
      <PlayCard variant="deed" motion={motion} eyebrow={eyebrow(t.deedChoice, true)} text={card.body} foot={t.deedChoiceFoot}>
        <Options a={card.a} b={card.b} or={t.or} />
      </PlayCard>
    );
  }
  return <PlayCard variant="deed" motion={motion} eyebrow={eyebrow(t.deed, true)} text={card.body} foot={t.deedFoot} />;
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
