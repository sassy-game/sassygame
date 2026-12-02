import type { World } from "@/domain/game-kinds";

// The public pages' line icons: one stroke family (24px grid, 1.6 stroke, round joins), like the tab bar's.
// Always next to a word, or inside a control that has an aria-label.

const PATHS = {
  globe: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9z",
  menu: "M4 7h16M4 12h16M4 17h16",
  back: "M15 5l-7 7 7 7",
  right: "M9 5l7 7-7 7",
  heart: "M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z",
  book: "M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h10",
  install: "M8 3h8a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM12 8v6M9.5 11.5 12 14l2.5-2.5",
  check: "M5 12.5l4.5 4.5L19 7",
  lock: "M7 11V8a5 5 0 0 1 10 0v3M6 11h12v9H6z",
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
