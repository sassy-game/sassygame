import type { PackKind, World } from "@/domain/game-kinds";

export const WORLD_LABEL: Record<World, string> = { questions: "QUESTIONS", games: "GAMES", room: "GAME ROOM" };

export const KIND_LABEL: Record<PackKind, string> = {
  questions: "Küsimused",
  this_or_that: "See või too",
  guess: "Arva ära",
  challenge: "Väljakutsed",
  surprise: "Üllatus",
  scenarios: "Stsenaariumid",
};

export const KIND_HINT: Record<PackKind, string> = {
  questions: "Küsimuskaardid kergest sügavani.",
  this_or_that: "Kaks varianti, mõlemad valivad, siis avavad korraga. Võib sisaldada üllatuskaarte.",
  guess: "Üks vastab salaja, teine arvab.",
  challenge: "Ülesandekaardid kordamööda.",
  surprise: "Juhuslik ülesandekaart.",
  scenarios: "Juhendatud stsenaariumide kogu (GAME ROOM).",
};

export const INTENSITY_LABEL = ["", "1 · kerge", "2 · flirtiv", "3 · julge", "4 · kuum", "5 · kõige intensiivsem"] as const;
