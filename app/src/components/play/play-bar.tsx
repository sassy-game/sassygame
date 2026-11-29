import Link from "next/link";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

/** The strip above every player: a visible exit to the pack page and, while playing, the progress. */
export function PlayBar({
  exitHref,
  t,
  n,
  total,
}: {
  exitHref: string;
  t: Pick<GameTexts, "exit" | "exitLabel" | "progress" | "progressLabel">;
  /** 1-based number of the card on the table. */
  n?: number;
  total?: number;
}) {
  const showCount = typeof n === "number" && typeof total === "number" && total > 0;
  return (
    <div className={styles.barWrap}>
      <div className={styles.bar}>
        <Link href={exitHref} className={styles.exit} aria-label={t.exitLabel}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span>{t.exit}</span>
        </Link>
        {showCount && (
          <span className={styles.count}>
            <span className="sg-visually-hidden">{fill(t.progressLabel, { n, total })}</span>
            <span aria-hidden="true">{fill(t.progress, { n, total })}</span>
          </span>
        )}
      </div>
      {showCount && (
        <div className={styles.track} aria-hidden="true">
          <div className={styles.fill} style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />
        </div>
      )}
    </div>
  );
}
