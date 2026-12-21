// The three worlds and the ways a pack is played. One pack kind belongs to exactly one world.

export const WORLDS = ["questions", "games", "room"] as const;
export type World = (typeof WORLDS)[number];

export const PACK_KINDS = ["questions", "this_or_that", "guess", "challenge", "surprise", "scenarios"] as const;
export type PackKind = (typeof PACK_KINDS)[number];

export const WORLD_OF_KIND: Record<PackKind, World> = {
  questions: "questions",
  this_or_that: "games",
  guess: "games",
  challenge: "games",
  surprise: "games",
  scenarios: "room",
};

export const KINDS_OF_WORLD: Record<World, PackKind[]> = {
  questions: ["questions"],
  games: ["this_or_that", "guess", "challenge", "surprise"],
  room: ["scenarios"],
};

export const CARD_TYPES = ["question", "choice", "task", "guess", "challenge"] as const;
export type CardType = (typeof CARD_TYPES)[number];

/**
 * The card types a pack of each kind may hold (the admin offers only these; the first is a new card's type).
 * Every CHALLENGES pack is one plain deck (Maria, 20.12) mixing three kinds of card: questions, choices (A or B) and red
 * deed cards ("task"). The old "challenge" type was a deed card too and became "task" (drizzle 0005); GUESS keeps its
 * own type until Maria says whether it stays.
 */
export const CARD_TYPES_OF_KIND: Record<PackKind, CardType[]> = {
  questions: ["question"],
  this_or_that: ["choice", "question", "task"],
  guess: ["guess", "question", "choice", "task"],
  challenge: ["task", "question", "choice"],
  surprise: ["task", "question", "choice"],
  scenarios: [],
};

/** A red deed card ("teokaart") in play. */
export const isDeedType = (t: CardType) => t === "task" || t === "challenge";

/** A card whose two options are optional, both or none: a guess with answers, a deed card the player picks a side of. */
export const hasOptionalPair = (t: CardType) => t === "guess" || isDeedType(t);

export const isWorld = (v: unknown): v is World => typeof v === "string" && (WORLDS as readonly string[]).includes(v);
