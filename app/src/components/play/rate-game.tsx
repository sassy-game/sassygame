"use client";

import { useId } from "react";
import { readLocal, useLocal, writeLocal } from "./local-store";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

/** Saves the stars on the server: the game is bound in (play/_lib/actions.ts, rateGame); the phone's id is passed. */
export type RateAction = (stars: number, device: string | null) => Promise<"ok" | "no">;

const STAR = "M12 3.2l2.66 5.39 5.95.87-4.3 4.2 1.01 5.92L12 16.78 6.68 19.58l1.01-5.92-4.3-4.2 5.95-.87z";

/** The random id this phone rates with when no one is signed in (never anything about the person). */
function deviceId(): string | null {
  const saved = readLocal("sg-device");
  if (saved) return saved;
  if (typeof crypto === "undefined" || typeof crypto.randomUUID !== "function") return null;
  const id = crypto.randomUUID();
  writeLocal("sg-device", id);
  return readLocal("sg-device") === id ? id : null;
}

/**
 * "Kuidas mäng meeldis?" on the last card (Maria, 18.12; option A of the canvas page b3): five stars, a tap saves at
 * once and says thanks. The stars stay on this phone (`game` names the deck or scenario), so the card shows them again
 * on the next game; a new tap replaces them. `rate` null (an admin trying a pack that is not live yet) saves nothing.
 */
export function RateGame({ game, t, rate }: { game: string; t: GameTexts["rate"]; rate: RateAction | null }) {
  const key = `sg-rated:${game}`;
  const saved = Number(useLocal(key)) || 0;
  const id = useId();

  const pick = (stars: number) => {
    if (stars === saved) return;
    writeLocal(key, String(stars));
    rate?.(stars, deviceId()).catch(() => {});
  };

  return (
    <div className={styles.rate} role="radiogroup" aria-labelledby={`${id}-q`}>
      <span id={`${id}-q`} className={styles.rateQuestion}>
        {t.question}
      </span>
      <span className={styles.stars}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label key={n} className={styles.star} data-on={n <= saved ? "" : undefined} style={{ "--n": n } as React.CSSProperties}>
            <input type="radio" name={id} value={n} checked={n === saved} onChange={() => pick(n)} className="sg-visually-hidden" />
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={STAR} />
            </svg>
            <span className="sg-visually-hidden">{fill(t.star, { n })}</span>
          </label>
        ))}
      </span>
      <span className={styles.rateSays} aria-live="polite">
        {saved ? (
          <span key={saved} className={styles.rateThanks}>
            {t.thanks} <b>{saved} / 5</b>
          </span>
        ) : (
          <span className={styles.rateHint}>{t.hint}</span>
        )}
      </span>
    </div>
  );
}
