import Link from "next/link";
import { SiteIcon } from "@/components/site/icons";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

/**
 * The bar above every player (direction F): a round glass button that leaves for the pack page, the count in the middle
 * and a thin white progress line under it. On a phone it takes the place of the site header (data-subbar).
 */
export function PlayBar({
  exitHref,
  t,
  n,
  total,
  steps = false,
}: {
  exitHref: string;
  t: Pick<GameTexts, "exit" | "exitLabel" | "progress" | "progressLabel">;
  /** 1-based number of the card on the table. */
  n?: number;
  total?: number;
  /** One bar per step (a GAME ROOM scenario) in place of one line. */
  steps?: boolean;
}) {
  const showCount = typeof n === "number" && typeof total === "number" && total > 0;
  return (
    <div className={styles.barWrap} data-subbar="">
      <div className={styles.bar}>
        <Link href={exitHref} className={styles.exit} aria-label={t.exitLabel}>
          <SiteIcon name="close" />
        </Link>
        {showCount && (
          <span className={styles.count}>
            <span className="sg-visually-hidden">{fill(t.progressLabel, { n, total })}</span>
            <span aria-hidden="true">{fill(t.progress, { n, total })}</span>
          </span>
        )}
        <span className={styles.barEnd} aria-hidden="true" />
      </div>
      {showCount &&
        (steps ? (
          <div className={styles.steps} aria-hidden="true">
            {Array.from({ length: total }, (_, i) => (
              <i key={i} data-on={i < n ? "" : undefined} />
            ))}
          </div>
        ) : (
          <div className={styles.track} aria-hidden="true">
            <div className={styles.fill} style={{ width: `${Math.min(100, (n / total) * 100)}%` }} />
          </div>
        ))}
    </div>
  );
}
