"use client";

import { useId, useState } from "react";
import { Sheet } from "@/components/site/sheet";
import { cleanComment, COMMENT_MAX } from "@/domain/comment-text";
import { readLocal, useLocal, writeLocal } from "./local-store";
import styles from "./play.module.css";
import { fill, type GameTexts } from "./texts";

/** Saves the stars on the server: the game is bound in (play/_lib/actions.ts, rateGame); the phone's id is passed. */
export type RateAction = (stars: number, device: string | null) => Promise<"ok" | "no">;
/** Saves the few words after the stars (commentGame); an empty text takes them away. */
export type CommentAction = (text: string, device: string | null) => Promise<"ok" | "no">;
/** What the last card saves with. Null (an admin trying a pack that is not live yet) saves nothing and asks for no words. */
export type RateActions = { rate: RateAction; comment: CommentAction };

const STAR = "M12 3.2l2.66 5.39 5.95.87-4.3 4.2 1.01 5.92L12 16.78 6.68 19.58l1.01-5.92-4.3-4.2 5.95-.87z";
const PEN = "M4 20h4L19 9l-4-4L4 16z M14 6l4 4";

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
 * on the next game; a new tap replaces them. After the stars, a quiet link offers a few words (canvas b3, 7 to 9): a
 * sheet with a field; once sent, the card says so and "Muuda" opens the same words again.
 */
export function RateGame({ game, t, actions }: { game: string; t: GameTexts["rate"]; actions: RateActions | null }) {
  const key = `sg-rated:${game}`;
  const saidKey = `sg-said:${game}`;
  const saved = Number(useLocal(key)) || 0;
  const said = useLocal(saidKey);
  const [open, setOpen] = useState(false);
  const [round, setRound] = useState(0); // each opening starts again from the saved words; kept while the sheet fades out
  const id = useId();

  const pick = (stars: number) => {
    if (stars === saved) return;
    writeLocal(key, String(stars));
    actions?.rate(stars, deviceId()).catch(() => {});
  };
  const openWords = () => {
    setRound((r) => r + 1);
    setOpen(true);
  };

  return (
    <div className={styles.rate}>
      <span id={`${id}-q`} className={styles.rateQuestion}>
        {t.question}
      </span>
      <span className={styles.stars} role="radiogroup" aria-labelledby={`${id}-q`}>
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
      {saved > 0 && actions && (
        <span className={styles.rateSent} aria-live="polite">
          {said ? (
            <>
              {t.sent}{" "}
              <button type="button" className={styles.rateWords} onClick={openWords}>
                <Pen />
                {t.edit}
              </button>
            </>
          ) : (
            <button type="button" className={styles.rateWords} onClick={openWords}>
              <Pen />
              {t.add}
            </button>
          )}
        </span>
      )}
      {actions && (
        <Sheet open={open} onClose={() => setOpen(false)} label={t.title}>
          {round > 0 && (
            <Words
              key={round}
              t={t}
              stars={saved}
              said={said ?? ""}
              send={actions.comment}
              onSent={(words) => {
                writeLocal(saidKey, words);
                setOpen(false);
              }}
              onCancel={() => setOpen(false)}
            />
          )}
        </Sheet>
      )}
    </div>
  );
}

function Pen() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d={PEN} />
    </svg>
  );
}

/** The sheet's field: the player's stars, up to COMMENT_MAX characters, Saada and Loobu. An empty field takes earlier words away. */
function Words({
  t,
  stars,
  said,
  send,
  onSent,
  onCancel,
}: {
  t: GameTexts["rate"];
  stars: number;
  said: string;
  send: CommentAction;
  onSent: (words: string | null) => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(said);
  const [state, setState] = useState<"idle" | "sending" | "failed">("idle");
  const id = useId();
  const words = cleanComment(text);
  const nothing = !words && !said; // nothing written and nothing to take away

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (state === "sending" || nothing) return;
    setState("sending");
    const res = await send(words ?? "", deviceId()).catch(() => "no" as const);
    if (res === "ok") onSent(words);
    else setState("failed");
  };

  return (
    <form className={styles.words} onSubmit={submit} aria-labelledby={`${id}-t`}>
      <h2 id={`${id}-t`} className={styles.wordsTitle}>
        {t.title}
      </h2>
      <p className={styles.wordsStars}>
        {t.yours}
        <span role="img" aria-label={`${stars} / 5`}>
          {[1, 2, 3, 4, 5].map((n) => (
            <svg key={n} viewBox="0 0 24 24" aria-hidden="true" data-on={n <= stars ? "" : undefined}>
              <path d={STAR} />
            </svg>
          ))}
        </span>
      </p>
      <textarea
        className={`sg-textarea ${styles.wordsField}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          if (state === "failed") setState("idle");
        }}
        maxLength={COMMENT_MAX}
        rows={4}
        placeholder={t.placeholder}
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-n`}
      />
      <p className={styles.wordsHelp}>
        <span id={`${id}-n`}>{t.note}</span>
        <span aria-hidden="true">
          {text.length} / {COMMENT_MAX}
        </span>
      </p>
      {state === "failed" && (
        <p className={styles.wordsFail} role="alert">
          {t.failed}
        </p>
      )}
      <div className={styles.wordsActs}>
        <button type="submit" className="sg-btn sg-btn--white sg-btn--block" disabled={nothing} aria-busy={state === "sending"}>
          {state === "sending" ? t.sending : t.send}
        </button>
        <button type="button" className="sg-btn sg-btn--text" onClick={onCancel}>
          {t.cancel}
        </button>
      </div>
    </form>
  );
}
