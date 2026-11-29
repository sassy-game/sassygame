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

/** The card types a pack of each kind may hold (the admin offers only these). */
export const CARD_TYPES_OF_KIND: Record<PackKind, CardType[]> = {
  questions: ["question"],
  // "task" cards mixed into a this-or-that pack are its surprise cards.
  this_or_that: ["choice", "task"],
  guess: ["guess"],
  challenge: ["challenge"],
  surprise: ["task"],
  scenarios: [],
};

export const isWorld = (v: unknown): v is World => typeof v === "string" && (WORLDS as readonly string[]).includes(v);
