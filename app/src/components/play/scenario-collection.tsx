import Link from "next/link";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import type { TimerBounds } from "@/domain/play/timer";
import { LockIcon } from "./end-screen";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";
import { EmojiText } from "@/components/content/emoji-text";

export type ScenarioTile = { href: string; title: string; tagline: string; timer: TimerBounds | null; photo: PhotoSource };

export function minutesLabel(t: GameTexts["scenarios"], timer: TimerBounds) {
  return timer.min === timer.max ? fill(t.minutesFixed, { n: timer.min }) : fill(t.minutes, { min: timer.min, max: timer.max });
}

const Chevron = () => (
  <svg className={styles.chevron} viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M9 5l7 7-7 7" />
  </svg>
);

/**
 * A GAME ROOM collection (direction F): its name low on the pack's photo, the note that every card is optional, then its
 * playable scenarios as a grouped list with their photos, and one locked row with the count of the rest (their texts
 * are never sent). `continueAt`: the scenario a signed-in player was on.
 */
export function ScenarioCollection({
  kicker,
  title,
  tagline,
  tiles,
  lockedCount,
  continueAt,
  packHref,
  t,
}: {
  kicker: string;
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
        <span className="sg-kicker">{kicker}</span>
        <h1 className={styles.collectionTitle}><EmojiText text={title} /></h1>
        {tagline && <p className="sg-lead"><EmojiText text={tagline} /></p>}
        <div className={styles.stopNote}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="11" width="14" height="10" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
          </svg>
          <p>{t.consent}</p>
        </div>
      </header>

      <h2 className={styles.listTitle}>{ts.heading}</h2>
      {tiles.length === 0 && lockedCount === 0 ? (
        <p className="sg-note">{ts.empty}</p>
      ) : (
        <ol className={styles.rows}>
          {tiles.map((s, i) => (
            <li key={s.href}>
              <Link href={s.href} className={styles.row}>
                <Photo photo={s.photo} className={styles.rowPhoto} sizes="56px" />
                <span className={styles.rowText}>
                  <b className={styles.rowTitle}><EmojiText text={s.title} /></b>
                  <span className={styles.rowSub}>
                    <EmojiText text={[s.tagline, s.timer && minutesLabel(ts, s.timer)].filter(Boolean).join(", ")} />
                  </span>
                  {continueAt === i && <span className={styles.rowCta}>{ts.continueHere}</span>}
                </span>
                <Chevron />
              </Link>
            </li>
          ))}
          {lockedCount > 0 && (
            <li>
              <Link href={packHref} className={styles.row}>
                <span className={styles.rowLock}>
                  <LockIcon size={22} />
                </span>
                <span className={styles.rowText}>
                  <span className={styles.rowSub}>{fill(ts.lockedMore, { n: lockedCount })}</span>
                  <span className={styles.rowCta}>{t.locked.cta}</span>
                </span>
                <Chevron />
              </Link>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}
