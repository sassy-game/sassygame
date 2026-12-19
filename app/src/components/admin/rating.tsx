import { EmojiText } from "@/components/content/emoji-text";
import { fmtDate, TZ } from "@/domain/admin/form";
import { averageText, type PackRating, type PlayerComment, type Score } from "@/domain/ratings";
import { pick } from "@/i18n/field";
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

const STAR = "M12 3.2l2.66 5.39 5.95.87-4.3 4.2 1.01 5.92L12 16.78 6.68 19.58l1.01-5.92-4.3-4.2 5.95-.87z";
const DAY = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });

/** "Täna", "Eile" or the date, in Tallinn time. */
function dayText(at: Date, now = new Date()): string {
  const day = DAY.format(at);
  if (day === DAY.format(now)) return "Täna";
  if (day === DAY.format(new Date(now.getTime() - 24 * 60 * 60 * 1000))) return "Eile";
  return fmtDate(at);
}

/**
 * The pack editor's "Mida mängijad kirjutasid": the few words players added after their stars (canvas b3, 10), newest
 * first, each with its stars and day, and whether the player had an account (never who). Only the admin sees them.
 */
export function PlayerComments({ comments }: { comments: { total: number; items: PlayerComment[] } }) {
  if (!comments.total) {
    return <p className={styles.hint}>Kommentaare veel pole. Pärast tärne saab mängija soovi korral lisada paar sõna: need tulevad siia.</p>;
  }
  const now = new Date();
  return (
    <>
      <ul className={styles.comments}>
        {comments.items.map((c, i) => (
          <li key={`${c.at.getTime()}-${i}`}>
            <span className={styles.commentMeta}>
              <span className={styles.commentStars} role="img" aria-label={`${c.stars} tärni viiest`}>
                {[1, 2, 3, 4, 5].map((n) => (
                  <svg key={n} viewBox="0 0 24 24" aria-hidden="true" data-on={n <= c.stars ? "" : undefined}>
                    <path d={STAR} />
                  </svg>
                ))}
              </span>
              <span>
                {dayText(c.at, now)} · {c.withAccount ? "mängija kontoga" : "mängija ilma kontota"}
                {c.scenario ? ` · ${pick(c.scenario, "et")}` : ""}
              </span>
            </span>
            <p>
              <EmojiText text={c.text} />
            </p>
          </li>
        ))}
      </ul>
      <p className={styles.hint}>
        {comments.total > comments.items.length ? `Siin on ${comments.items.length} uuemat, kokku ${comments.total}. ` : "Uuemad eespool. "}
        Neid näete ainult teie: saidil neid ei näidata.
      </p>
    </>
  );
}
