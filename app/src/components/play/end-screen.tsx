import Link from "next/link";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

export function LockIcon({ size = 28 }: { size?: number }) {
  return (
    <svg className={styles.lock} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

/** A compact "locked" note under a card (SURPRISE after the preview deck is drawn). */
export function LockedNote({ t, lockedCount, packHref }: { t: Pick<GameTexts, "locked">; lockedCount: number; packHref: string }) {
  return (
    <div className={styles.lockedNote}>
      <LockIcon size={22} />
      <div>
        <p className={styles.lockedNoteTitle}>{t.locked.title}</p>
        <p className={styles.lockedNoteText}>{fill(t.locked.text, { n: lockedCount })}</p>
      </div>
      <Link href={packHref} className="sg-btn sg-btn--primary">
        {t.locked.cta}
      </Link>
    </div>
  );
}

/**
 * The last card of a deck. With locked cards left (a preview), it is the "locked" card that leads to the pack page,
 * where buying happens; otherwise the end of the pack with the game's result (`children`).
 */
export function EndScreen({
  t,
  lockedCount,
  packHref,
  onRestart,
  title,
  children,
}: {
  t: Pick<GameTexts, "end" | "locked" | "playAgain" | "backToPack">;
  lockedCount: number;
  packHref: string;
  onRestart: () => void;
  /** Replaces the end title (e.g. "Every card has been drawn"). */
  title?: string;
  children?: React.ReactNode;
}) {
  if (lockedCount > 0) {
    return (
      <div className={styles.stage}>
        <section className={`sg-card ${styles.card} ${styles.endCard} ${styles.deal}`} data-variant="locked" aria-labelledby="play-end-title">
          <div className={styles.cardTop}>
            <LockIcon />
          </div>
          <div className={styles.cardBody}>
            <h2 id="play-end-title" className={styles.endTitle}>
              {t.locked.title}
            </h2>
            <p className={styles.endText}>{fill(t.locked.text, { n: lockedCount })}</p>
            {children}
          </div>
          <div className={styles.endActions}>
            <Link href={packHref} className="sg-btn sg-btn--primary sg-btn--block">
              {t.locked.cta}
            </Link>
            <button type="button" className="sg-btn sg-btn--ghost sg-btn--block" onClick={onRestart}>
              {t.locked.again}
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className={styles.stage}>
      <section className={`sg-card ${styles.card} ${styles.endCard} ${styles.deal}`} aria-labelledby="play-end-title">
        <div className={styles.cardTop} />
        <div className={styles.cardBody}>
          <h2 id="play-end-title" className={styles.endTitle}>
            {title ?? t.end.title}
          </h2>
          <p className={styles.endText}>{t.end.text}</p>
          {children}
        </div>
        <div className={styles.endActions}>
          <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={onRestart}>
            {t.playAgain}
          </button>
          <Link href={packHref} className="sg-btn sg-btn--ghost sg-btn--block">
            {t.backToPack}
          </Link>
        </div>
      </section>
    </div>
  );
}
