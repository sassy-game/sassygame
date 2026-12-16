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
 * Every CHALLENGES pack is one mixed deck played turn by turn (16.12): questions, choices and surprises ("task") side by
 * side, next to the kind's own type.
 */
export const CARD_TYPES_OF_KIND: Record<PackKind, CardType[]> = {
  questions: ["question"],
  this_or_that: ["choice", "question", "task"],
  guess: ["guess", "question", "choice", "task"],
  challenge: ["challenge", "question", "choice", "task"],
  surprise: ["task", "question", "choice"],
  scenarios: [],
};

export const isWorld = (v: unknown): v is World => typeof v === "string" && (WORLDS as readonly string[]).includes(v);
