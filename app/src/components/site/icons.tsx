import type { World } from "@/domain/game-kinds";

// The public pages' line icons: one stroke family (24px grid, 1.6 stroke, round joins), like the tab bar's.
// Always next to a word, or inside a control that has an aria-label.

const PATHS = {
  menu: "M5 9h14M5 15h14",
  back: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  down: "M6 9.5l6 6 6-6",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  book: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10",
  install: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 8v6M9.5 11.5 12 14l2.5-2.5",
  check: "M5 12.5l4.5 4.5L19 7",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
  // direction F
  arrow: "M7 17L17 7M9 7h8v8",
  close: "M6 6l12 12M18 6L6 18",
  play: "M8 5.5v13l10.5-6.5z",
  pause: "M9 5.5v13M15 5.5v13",
  share: "M12 3v12M8 7l4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7",
  cards: "M3 7a2 2 0 0 1 2-2h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM14 6.5l4.5 1.2a2 2 0 0 1 1.4 2.4l-2.6 9.6a2 2 0 0 1-2.4 1.4l-1.2-.3",
  gift: "M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7.5 6.5 7.5 5S9.5 3 12 7.5C14.5 3 16.5 3.5 16.5 5S15 7.5 12 7.5z",
  mail: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3.5 7l8.5 6 8.5-6",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  bank: "M4 9.5 12 4l8 5.5zM6 12.5v5M10 12.5v5M14 12.5v5M18 12.5v5M4 20h16",
  card: "M4 6h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM3 10h18M6.5 14.5h4",
  timer: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2.5M9 2h6",
  phone: "M9.5 3h5A2.5 2.5 0 0 1 17 5.5v13a2.5 2.5 0 0 1-2.5 2.5h-5A2.5 2.5 0 0 1 7 18.5v-13A2.5 2.5 0 0 1 9.5 3zM11 18h2",
  // the worlds' suits
  questions: "M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z",
  games: "M12 2c1.8 3.6 4.4 6.9 7.5 10-3.1 3.1-5.7 6.4-7.5 10-1.8-3.6-4.4-6.9-7.5-10C7.6 8.9 10.2 5.6 12 2z",
  room: "M12 3a4.5 4.5 0 0 0-2.1 8.5L8.5 21h7l-1.4-9.5A4.5 4.5 0 0 0 12 3z",
} as const;

export type SiteIconName = keyof typeof PATHS;

export function SiteIcon({ name, size = 22, filled = false, className }: { name: SiteIconName; size?: number; filled?: boolean; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <path d={PATHS[name]} fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** A world's suit (QUESTIONS, GAMES, GAME ROOM). */
export const Suit = ({ world, size = 18, className }: { world: World; size?: number; className?: string }) => (
  <SiteIcon name={world} size={size} className={className} />
);
