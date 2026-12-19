import type { PhotoSource } from "@/components/photo/photos";
import type { PlayCard } from "@/domain/play/cards";
import type { SavedGame } from "@/domain/play/saved";
import type { Partner } from "@/domain/play/turns";
import type { GameTexts } from "./texts";

/** What every board (one per pack kind) gets from the player. */
export type BoardProps = {
  cards: PlayCard[];
  /** Index to begin from (0, or where the player stopped). */
  start: number;
  t: GameTexts;
  /** A partner's name, or "Partner 1/2". */
  name: (p: Partner) => string;
  /** Scores and seed saved on this phone when continuing; empty for a new game. */
  saved: SavedGame;
  /** SURPRISE: the deck's shuffle seed for this game. */
  seed: number;
  /** Cards of the pack that stay locked (a preview): the end card then leads to the pack page. */
  lockedCount: number;
  packHref: string;
  exitHref: string;
  onProgress: (position: number, extra?: Omit<SavedGame, "p">) => void;
  /** A new game from the first card. */
  onRestart: () => void;
  /** The photo behind a task card ("surprise"): the owner's choice (admin, Pildid). */
  taskPhoto: PhotoSource;
  /** Shown under the last card (an admin's try of a pack that is not live yet). */
  endNote?: React.ReactNode;
  /** On the last card, under its text: the stars (only when the whole deck was played). */
  rate?: React.ReactNode;
};
