import styles from "./logo.module.css";

export const S_PATH =
  "M76 4 C34 8 4 36 24 64 C36 82 60 86 56 106 C52 120 40 130 22 138 C70 134 100 104 80 76 C66 58 42 52 46 34 C50 20 62 10 76 4 Z";

/** The flame-shaped S. */
export function Mark({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg className={className} width={size * (104 / 140)} height={size} viewBox="0 0 104 140" aria-hidden="true">
      <path fill="var(--red-hi)" d={S_PATH} />
    </svg>
  );
}

/** The wordmark file (public/brand): 795 × 128 px, white on see-through. */
const WORDMARK = { src: "/brand/sassygame-wordmark.webp", width: 795, height: 128 };

/**
 * Maria's logo "in the right font" (20.12): "sassy" bold, "game" light, white, with the red flame in front of it again
 * (Maria, 21.12: "nagu enne"; the opening screen still shows only the flame). `size` is its height in px. The flame is
 * as tall as the logo, its middle on the letters' middle (Dim, 21.12): the picture also holds the tails of y and g under
 * the letters (letters 3 to 95 of its 128 px), so the flame is raised by an eighth of the height. The image has no name
 * of its own (`alt=""`): the link around it names it.
 */
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <span className={styles.logo} style={{ gap: Math.round(size * 0.3) }}>
      <Mark size={size} className={styles.mark} />
      {/* eslint-disable-next-line @next/next/no-img-element -- one small see-through WebP, the same on every page */}
      <img src={WORDMARK.src} alt="" width={Math.round((size * WORDMARK.width) / WORDMARK.height)} height={size} decoding="async" fetchPriority="high" />
    </span>
  );
}
