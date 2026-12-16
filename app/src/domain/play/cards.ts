import type { CardType } from "@/domain/game-kinds";
import type { Card } from "@/domain/packs";
import type { Locale } from "@/i18n/config";
import { pick } from "@/i18n/field";

// The card as the browser gets it: only the texts of one language, nothing else of the row.

export type PlayCard = {
  id: string;
  type: CardType;
  /** 1 (light) to 5 (deep). */
  level: number;
  body: string;
  a: string;
  b: string;
};

export function toPlayCard(card: Pick<Card, "id" | "type" | "level" | "body" | "optionA" | "optionB">, locale: Locale): PlayCard {
  return {
    id: card.id,
    type: card.type,
    level: Math.min(5, Math.max(1, card.level)),
    body: pick(card.body, locale),
    a: pick(card.optionA, locale),
    b: pick(card.optionB, locale),
  };
}

/** Both options filled in: a choice to pick from (THIS OR THAT, GUESS with options). */
export const hasOptions = (card: Pick<PlayCard, "a" | "b">) => card.a.trim() !== "" && card.b.trim() !== "";

/** A "task" card (or a choice card without both options) is a SURPRISE CARD: an action, not a choice. */
export const isSurpriseCard = (card: Pick<PlayCard, "type" | "a" | "b">) => card.type === "task" || !hasOptions(card);

/**
 * How a card plays in CHALLENGES (the games world, the owner's letter of 16.12): one mixed deck, turn by turn, and each
 * card is for whoever's turn it is. "question": answered aloud; "choice": two options, the player picks one; "surprise":
 * an action, hidden until the player opens it.
 */
export type TurnMode = "question" | "choice" | "surprise";

export function turnMode(card: Pick<PlayCard, "type" | "a" | "b">): TurnMode {
  if (card.type === "question") return "question";
  if (card.type === "guess") return hasOptions(card) ? "choice" : "question";
  if (card.type === "choice") return hasOptions(card) ? "choice" : "surprise";
  return "surprise";
}
