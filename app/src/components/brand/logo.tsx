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

/** The S and the wordmark: "sassy" bold, "game" light (direction F). `size` is the height of the S and of the type. */
export function Logo({ size = 23 }: { size?: number }) {
  return (
    <span className={styles.logo} style={{ fontSize: size }}>
      <Mark size={size} />
      <span className={styles.word}>
        <b>sassy</b>game
      </span>
    </span>
  );
}
