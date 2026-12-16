import { WORLD_OF_KIND, type PackKind, type World } from "@/domain/game-kinds";
import { getDict } from "@/i18n/dict";

/** The worlds by the names the player sees (Küsimused, Väljakutsed, Mängutuba). */
export const WORLD_LABEL: Record<World, string> = {
  questions: getDict("et").common.worlds.questions.title,
  games: getDict("et").common.worlds.games.title,
  room: getDict("et").common.worlds.room.title,
};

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
  scenarios: "Juhendatud stsenaariumide kogu (Mängutuba).",
};

/** "Väljakutsed · See või too"; only "Küsimused" where a kind and its world share the name. */
export function kindWithWorld(kind: PackKind): string {
  const world = WORLD_LABEL[WORLD_OF_KIND[kind]];
  return world === KIND_LABEL[kind] ? world : `${world} · ${KIND_LABEL[kind]}`;
}

export const INTENSITY_LABEL = ["", "1 · kerge", "2 · flirtiv", "3 · julge", "4 · kuum", "5 · kõige intensiivsem"] as const;
