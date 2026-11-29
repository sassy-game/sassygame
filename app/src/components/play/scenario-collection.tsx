import Link from "next/link";
import type { TimerBounds } from "@/domain/play/timer";
import { LockIcon } from "./end-screen";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

export type ScenarioTile = { href: string; title: string; tagline: string; timer: TimerBounds | null };

export function minutesLabel(t: GameTexts["scenarios"], timer: TimerBounds) {
  return timer.min === timer.max ? fill(t.minutesFixed, { n: timer.min }) : fill(t.minutes, { min: timer.min, max: timer.max });
}

/**
 * A GAME ROOM collection: its playable scenarios as cards, then one locked card with the count of the rest (their
 * texts are never sent). `continueAt`: the scenario a signed-in player was on.
 */
export function ScenarioCollection({
  title,
  tagline,
  tiles,
  lockedCount,
  continueAt,
  packHref,
  t,
}: {
  title: string;
  tagline: string;
  tiles: ScenarioTile[];
  lockedCount: number;
  continueAt: number | null;
  packHref: string;
  t: GameTexts;
}) {
  const ts = t.scenarios;
  return (
    <div className={styles.screen} data-wide="">
      <PlayBar exitHref={packHref} t={t} />
      <header className={styles.collectionHead}>
        <h1 className={styles.introTitle}>{title}</h1>
        {tagline && <p className={styles.introTagline}>{tagline}</p>}
        <p className={styles.consent}>{t.consent}</p>
      </header>

      <h2 className="sg-visually-hidden">{ts.heading}</h2>
      {tiles.length === 0 && lockedCount === 0 ? (
        <p className="sg-note">{ts.empty}</p>
      ) : (
        <ol className={styles.tiles}>
          {tiles.map((s, i) => (
            <li key={s.href}>
              <Link href={s.href} className={`sg-card ${styles.tile}`}>
                <span className={styles.tileTop}>
                  <span className={styles.tileNumber} aria-hidden="true">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  {continueAt === i && <span className="sg-chip sg-chip--accent">{ts.continueHere}</span>}
                </span>
                <span className={styles.tileBody}>
                  <span className={styles.tileTitle}>{s.title}</span>
                  {s.tagline && <span className={styles.tileTagline}>{s.tagline}</span>}
                  {s.timer && <span className="sg-chip">{minutesLabel(ts, s.timer)}</span>}
                </span>
              </Link>
            </li>
          ))}
          {lockedCount > 0 && (
            <li>
              <Link href={packHref} className={`sg-card ${styles.tile}`} data-locked="">
                <span className={styles.tileTop}>
                  <LockIcon size={24} />
                </span>
                <span className={styles.tileBody}>
                  <span className={styles.tileTagline}>{fill(ts.lockedMore, { n: lockedCount })}</span>
                  <span className={styles.tileCta}>{t.locked.cta}</span>
                </span>
              </Link>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
