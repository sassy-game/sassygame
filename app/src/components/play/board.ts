import type { PlayCard } from "@/domain/play/cards";
import type { SavedGame } from "@/domain/play/saved";
import type { GameTexts } from "./texts";

/** What the board gets from the player. */
export type BoardProps = {
  cards: PlayCard[];
  /** Index to begin from (0, or where the player stopped). */
  start: number;
  t: GameTexts;
  /** Scores and seed saved on this phone when continuing; empty for a new game. */
  saved: SavedGame;
  /** CHALLENGES: the deck's shuffle seed for this game. */
  seed: number;
  /** Cards of the pack that stay locked (a preview): the end card then leads to the pack page. */
  lockedCount: number;
  packHref: string;
  exitHref: string;
  onProgress: (position: number, extra?: Omit<SavedGame, "p">) => void;
  /** A new game from the first card. */
  onRestart: () => void;
  /** Shown under the last card (an admin's try of a pack that is not live yet). */
  endNote?: React.ReactNode;
  /** On the last card, under its text: the stars (only when the whole deck was played). */
  rate?: React.ReactNode;
};
