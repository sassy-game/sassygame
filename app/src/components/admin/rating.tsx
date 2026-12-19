import { averageText, type PackRating, type Score } from "@/domain/ratings";
import styles from "./admin.module.css";

// Players' stars (the last card of a game, domain/ratings.ts) as the admin sees them.

const said = (s: Score) => `Mängijate hinnang ${averageText(s.average)} tärni viiest, ${s.count} ${s.count === 1 ? "hinnang" : "hinnangut"}`;

/** "★ 4,6 (12)" in a list row. Nothing when no one has rated yet. */
export function RatingShort({ score }: { score: Score | undefined }) {
  if (!score) return null;
  return (
    <span className={styles.ratingShort} title={said(score)} aria-label={said(score)}>
      ★ {averageText(score.average)} <span>({score.count})</span>
    </span>
  );
}

/** The pack editor's "Mängijate hinnang": the average, how many, and how the stars spread from five to one. */
export function RatingPanel({ rating }: { rating: PackRating }) {
  if (!rating.count) {
    return <p className={styles.hint}>Hinnanguid veel pole. Mängu lõpus saab mängija anda ühest viie tärnini.</p>;
  }
  const most = Math.max(...rating.spread);
  return (
    <>
      <p className={styles.ratingBig} aria-label={said(rating)}>
        ★ {averageText(rating.average)}
        <span>
          {rating.count} {rating.count === 1 ? "hinnang" : "hinnangut"}
        </span>
      </p>
      <ul className={styles.spread} aria-label="Mitu mängijat andis mitu tärni">
        {[5, 4, 3, 2, 1].map((n) => (
          <li key={n}>
            <span>{n} ★</span>
            <i style={{ "--v": `${most ? Math.round((rating.spread[n - 1] / most) * 100) : 0}%` } as React.CSSProperties} />
            <span>{rating.spread[n - 1]}</span>
          </li>
        ))}
      </ul>
      <p className={styles.hint}>Mängija annab tärnid mängu lõpus. Iga mängija hinnang loeb üks kord, uus puudutus asendab vana.</p>
    </>
  );
}
