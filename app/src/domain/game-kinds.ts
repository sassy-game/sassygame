// The three worlds and the ways a pack is played. One pack kind belongs to exactly one world.

export const WORLDS = ["questions", "games", "room"] as const;
export type World = (typeof WORLDS)[number];

export const PACK_KINDS = ["questions", "this_or_that", "guess", "challenge", "surprise", "scenarios"] as const;
export type PackKind = (typeof PACK_KINDS)[number];

/**
 * The kinds a pack can be made as or changed to. "this_or_that" (the secret A-or-B reveal) and "guess" are gone (Maria,
 * 21.12): drizzle 0006 made their packs plain CHALLENGES decks; the values stay in the database's list, unused.
 */
export const OFFERED_KINDS = ["questions", "challenge", "surprise", "scenarios"] as const satisfies readonly PackKind[];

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
 * deed cards ("task"). The old "challenge" type was a deed card too and became "task" (drizzle 0005); the "guess" type
 * is gone as well (Maria, 21.12; drizzle 0006 made those cards questions or choices). Neither is offered any more.
 */
export const CARD_TYPES_OF_KIND: Record<PackKind, CardType[]> = {
  questions: ["question"],
  this_or_that: ["choice", "question", "task"],
  guess: ["question", "choice", "task"],
  challenge: ["task", "question", "choice"],
  surprise: ["task", "question", "choice"],
  scenarios: [],
};

/** A red deed card in play; players see it as "Üllatuskaart" (Maria, 30.12). */
export const isDeedType = (t: CardType) => t === "task" || t === "challenge";

/** A card whose two options are optional, both or none: a deed card the player picks a side of (an old guess card). */
export const hasOptionalPair = (t: CardType) => t === "guess" || isDeedType(t);

export const isWorld = (v: unknown): v is World => typeof v === "string" && (WORLDS as readonly string[]).includes(v);
