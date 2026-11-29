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

/** THIS OR THAT: a "task" card (or a choice card without both options) is a SURPRISE CARD with just "Done". */
export const isSurpriseCard = (card: Pick<PlayCard, "type" | "a" | "b">) => card.type === "task" || !hasOptions(card);
