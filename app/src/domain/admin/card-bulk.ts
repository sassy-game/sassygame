import type { CardType } from "@/domain/game-kinds";

// The fast entry of cards: one card per line, pasted or typed. Pure, so the admin page shows the same result live in
// the browser that the server then saves.
//
// - An empty line is skipped.
// - "[3] text" sets that card's level (1–5); otherwise the chosen default level.
// - A choice card (THIS OR THAT) needs two options: "A | B", or "lead-in | A | B".
// - A guess card is "question", or "question | A | B" with two answers to pick from.
// - Every other type takes the whole line as its text ("|" stays as typed).

export const BULK_MAX_LINES = 500;
export const CARD_TEXT_MAX = 1000;

export type BulkCard = { line: number; level: number; body: string; optionA: string; optionB: string };
export type BulkLineError = { line: number; message: string };
export type BulkParse = { cards: BulkCard[]; errors: BulkLineError[] };

const LEVEL = /^\[([1-5])\]\s*/;

/** Splits one line into body and options for the card type; a string is the problem with it. */
function splitLine(type: CardType, text: string): { body: string; optionA: string; optionB: string } | string {
  if (type !== "choice" && type !== "guess") return { body: text, optionA: "", optionB: "" };
  const parts = text.split("|").map((p) => p.trim());
  if (type === "choice") {
    if (parts.length === 2 && parts[0] && parts[1]) return { body: "", optionA: parts[0], optionB: parts[1] };
    if (parts.length === 3 && parts[1] && parts[2]) return { body: parts[0], optionA: parts[1], optionB: parts[2] };
    return "Valikukaardil on vaja kahte varianti: „A | B“ või „sissejuhatus | A | B“.";
  }
  if (parts.length === 1) return { body: parts[0], optionA: "", optionB: "" };
  if (parts.length === 3 && parts[0] && parts[1] && parts[2]) return { body: parts[0], optionA: parts[1], optionB: parts[2] };
  return "Arvamiskaart on „küsimus“ või „küsimus | A | B“.";
}

/** One card per non-empty line, for `type` at `level` unless the line says "[n]". */
export function parseBulkCards(text: string, opts: { type: CardType; level: number }): BulkParse {
  const result: BulkParse = { cards: [], errors: [] };
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  for (const [i, raw] of lines.entries()) {
    const line = i + 1;
    let rest = raw.trim();
    if (!rest) continue;
    let level = opts.level;
    const m = LEVEL.exec(rest);
    if (m) {
      level = Number(m[1]);
      rest = rest.slice(m[0].length).trim();
    }
    if (!rest) {
      result.errors.push({ line, message: "Tekst puudub." });
      continue;
    }
    const split = splitLine(opts.type, rest);
    if (typeof split === "string") {
      result.errors.push({ line, message: split });
      continue;
    }
    if ([split.body, split.optionA, split.optionB].some((s) => s.length > CARD_TEXT_MAX)) {
      result.errors.push({ line, message: `Liiga pikk (kuni ${CARD_TEXT_MAX} märki).` });
      continue;
    }
    result.cards.push({ line, level, ...split });
  }
  if (result.cards.length + result.errors.length > BULK_MAX_LINES) {
    result.errors.unshift({ line: 0, message: `Korraga kuni ${BULK_MAX_LINES} kaarti.` });
  }
  return result;
}

/** A card as the translation fill sees it: its type decides how a line splits. */
export type ExistingCard = { id: string; type: CardType };
export type TranslationUpdate = { id: string; body?: string; optionA?: string; optionB?: string };

/**
 * Translations for existing cards, in their order: line n (non-empty) fills card n (the caller writes them into the
 * chosen language). A choice or guess line splits as above, and only the parts typed are written (a choice line
 * "A | B" leaves the lead-in as it was). "[n]" prefixes are ignored (a level is not a language's). More lines than
 * cards is an error, fewer is fine.
 */
export function parseBulkTranslations(text: string, existing: ExistingCard[]): { updates: TranslationUpdate[]; errors: BulkLineError[] } {
  const updates: TranslationUpdate[] = [];
  const errors: BulkLineError[] = [];
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((raw, i) => ({ line: i + 1, text: raw.trim().replace(LEVEL, "").trim() }))
    .filter((l) => l.text);
  if (lines.length > existing.length) {
    errors.push({ line: 0, message: `Ridu on ${lines.length}, kaarte ainult ${existing.length}.` });
    return { updates, errors };
  }
  for (const [n, { line, text: t }] of lines.entries()) {
    const card = existing[n];
    const split = splitLine(card.type, t);
    if (typeof split === "string") {
      errors.push({ line, message: split });
      continue;
    }
    if ([split.body, split.optionA, split.optionB].some((s) => s.length > CARD_TEXT_MAX)) {
      errors.push({ line, message: `Liiga pikk (kuni ${CARD_TEXT_MAX} märki).` });
      continue;
    }
    const u: TranslationUpdate = { id: card.id };
    if (split.body) u.body = split.body;
    if (split.optionA) u.optionA = split.optionA;
    if (split.optionB) u.optionB = split.optionB;
    updates.push(u);
  }
  return { updates, errors };
}
