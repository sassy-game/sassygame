import type { CSSProperties } from "react";
import styles from "./admin.module.css";

// The admin's icons: one stroke family (24px grid, 1.7 stroke), drawn as CSS masks so they take the text colour.
// Always next to a word, or with an aria-label on the control that holds them.

const svg = (body: string, attrs = "fill='none' stroke='%23000' stroke-width='1.7' stroke-linecap='round' stroke-linejoin='round'") =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' ${attrs}%3E${body}%3C/svg%3E")`;

const ICONS = {
  grid: svg("%3Cpath d='M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z'/%3E"),
  packs: svg("%3Cpath d='M9 3h10a1 1 0 0 1 1 1v13M5 6h10a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1z'/%3E"),
  doc: svg("%3Cpath d='M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h7'/%3E"),
  image: svg("%3Cpath d='M4 5h16v14H4zM4 16l5-5 4 4 2.5-2.5L20 17'/%3E%3Ccircle cx='15.5' cy='9' r='1.5'/%3E"),
  page: svg("%3Cpath d='M5 4h14v16H5zM9 8h6M9 12h6M9 16h3'/%3E"),
  tag: svg("%3Cpath d='M3 12V4h8l10 10-8 8zM7.5 8h.01'/%3E"),
  gift: svg("%3Cpath d='M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7.5 6.5 7.5 5S9.5 3 12 7.5C14.5 3 16.5 3.5 16.5 5S15 7.5 12 7.5z'/%3E"),
  mail: svg("%3Cpath d='M3.5 6h17v12.5h-17zM4 6.5l8 6.5 8-6.5'/%3E"),
  undo: svg("%3Cpath d='M9 6 4 11l5 5M4 11h10.5a5.5 5.5 0 0 1 0 11H11'/%3E"),
  link: svg("%3Cpath d='M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'/%3E"),
  receipt: svg("%3Cpath d='M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6'/%3E"),
  users: svg("%3Cpath d='M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 6.5M18 14a6 6 0 0 1 3.5 6'/%3E"),
  more: svg("%3Ccircle cx='5' cy='12' r='1.8'/%3E%3Ccircle cx='12' cy='12' r='1.8'/%3E%3Ccircle cx='19' cy='12' r='1.8'/%3E", ""),
  left: svg("%3Cpath d='M15 5l-7 7 7 7'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'"),
  right: svg("%3Cpath d='M9 5l7 7-7 7'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'"),
  down: svg("%3Cpath d='M5 9l7 7 7-7'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'"),
  up: svg("%3Cpath d='M5 15l7-7 7 7'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'"),
  search: svg("%3Cpath d='M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20'/%3E"),
  pencil: svg("%3Cpath d='M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4'/%3E"),
  upload: svg("%3Cpath d='M12 16V4M7 9l5-5 5 5M5 20h14'/%3E"),
  copy: svg("%3Cpath d='M8 8h11v12H8zM5 16V4h11'/%3E"),
  home: svg("%3Cpath d='M4 11 12 4l8 7M6 9.5V20h12V9.5'/%3E"),
  cloud: svg("%3Cpath d='M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.3A3.5 3.5 0 0 1 17 18zM9.5 13.5l2 2 3.5-3.5'/%3E"),
  cloudoff: svg("%3Cpath d='M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.6 1.3A3.5 3.5 0 0 1 17 18zM4 4l16 17'/%3E"),
  alert: svg("%3Cpath d='M12 4 2.5 20h19zM12 10v5M12 17.5h.01'/%3E", "fill='none' stroke='%23000' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'"),
  check: svg("%3Cpath d='M5 12.5l4.5 4.5L19 7.5'/%3E", "fill='none' stroke='%23000' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'"),
  x: svg("%3Cpath d='M6 6l12 12M18 6 6 18'/%3E", "fill='none' stroke='%23000' stroke-width='2.2' stroke-linecap='round'"),
  sliders: svg("%3Cpath d='M4 7h10M18 7h2M4 17h4M12 17h8M14 4.5v5M8 14.5v5'/%3E"),
  grip: svg("%3Ccircle cx='9' cy='6' r='1.5'/%3E%3Ccircle cx='15' cy='6' r='1.5'/%3E%3Ccircle cx='9' cy='12' r='1.5'/%3E%3Ccircle cx='15' cy='12' r='1.5'/%3E%3Ccircle cx='9' cy='18' r='1.5'/%3E%3Ccircle cx='15' cy='18' r='1.5'/%3E", ""),
  plus: svg("%3Cpath d='M12 5v14M5 12h14'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'"),
  // the text tools (text-tools.tsx): the shapes every text editor uses
  heading: svg("%3Cpath d='M6 5v14M17 5v14M6 12h11'/%3E", "fill='none' stroke='%23000' stroke-width='2.2' stroke-linecap='round'"),
  bold: svg("%3Cpath d='M7 5h5.5a3.5 3.5 0 0 1 0 7H7zM7 12h6.5a3.5 3.5 0 0 1 0 7H7z'/%3E", "fill='none' stroke='%23000' stroke-width='2.4' stroke-linejoin='round'"),
  italic: svg("%3Cpath d='M11 5h7M6 19h7M14.5 5l-5 14'/%3E", "fill='none' stroke='%23000' stroke-width='2' stroke-linecap='round'"),
  list: svg("%3Cpath d='M10 7h10M10 12h10M10 17h10'/%3E%3Ccircle cx='5' cy='7' r='1'/%3E%3Ccircle cx='5' cy='12' r='1'/%3E%3Ccircle cx='5' cy='17' r='1'/%3E", "fill='none' stroke='%23000' stroke-width='1.9' stroke-linecap='round'"),
  quote: svg("%3Ccircle cx='7.5' cy='9.5' r='2.3' fill='%23000'/%3E%3Ccircle cx='16.5' cy='9.5' r='2.3' fill='%23000'/%3E%3Cpath d='M9.8 9.5c0 4-1.8 6.6-4.8 8M18.8 9.5c0 4-1.8 6.6-4.8 8'/%3E", "fill='none' stroke='%23000' stroke-width='1.9' stroke-linecap='round'"),
  moon: svg("%3Cpath d='M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z'/%3E"),
  s: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 104 140'%3E%3Cpath d='M76 4 C34 8 4 36 24 64 C36 82 60 86 56 106 C52 120 40 130 22 138 C70 134 100 104 80 76 C66 58 42 52 46 34 C50 20 62 10 76 4 Z'/%3E%3C/svg%3E")`,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${styles.icon} ${className ?? ""}`}
      style={{ "--m": ICONS[name], width: size, height: size } as CSSProperties}
    />
  );
}
