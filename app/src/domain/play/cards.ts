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

/** Both options filled in: a choice to talk over (CHALLENGES), or a deed card the player picks a side of. */
export const hasOptions = (card: Pick<PlayCard, "a" | "b">) => card.a.trim() !== "" && card.b.trim() !== "";

/**
 * How a card plays in CHALLENGES (the games world, Maria's notes of 20.12): one plain deck, Back and Next, no names and
 * no turns. "question": read it out and talk; "choice": A or B, talked over (nothing to press); "deed": a red deed card,
 * a task for whoever opened it; "deedChoice": a red deed card with two options (do it yourself, or let the partner).
 * A guess card plays as a question or a choice (Maria decides whether those stay, 20.12).
 */
export type DeckMode = "question" | "choice" | "deed" | "deedChoice";

export function deckMode(card: Pick<PlayCard, "type" | "a" | "b">): DeckMode {
  const options = hasOptions(card);
  if (card.type === "task" || card.type === "challenge") return options ? "deedChoice" : "deed";
  return options && card.type !== "question" ? "choice" : "question";
}

/** A red card: the screen turns red and the card turns over when it comes. */
export const isDeed = (mode: DeckMode) => mode === "deed" || mode === "deedChoice";
