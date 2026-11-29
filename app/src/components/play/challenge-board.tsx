"use client";

import { useState } from "react";
import { turnOf } from "@/domain/play/turns";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

/** CHALLENGE: partners take turns. Done and Skip both move on; skipping is always fine and never counted. */
export function ChallengeBoard({ cards, start, t, name, lockedCount, packHref, exitHref, onProgress, onRestart }: BoardProps) {
  const [index, setIndex] = useState(start);
  const actions = useKeepFocus<HTMLDivElement>(index);
  const next = () => {
    setIndex(index + 1);
    onProgress(index + 1);
  };

  if (index >= cards.length) {
    return (
      <>
        <PlayBar exitHref={exitHref} t={t} />
        <div ref={actions}>
          <EndScreen t={t} lockedCount={lockedCount} packHref={packHref} onRestart={onRestart} />
        </div>
      </>
    );
  }

  const card = cards[index];
  const who = turnOf(index);
  return (
    <>
      <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />
      <p className={styles.turn} data-partner={who}>
        <span className={styles.turnDot} aria-hidden="true" />
        {fill(t.turn, { name: name(who) })}
      </p>
      <div className={styles.stage} data-room="m" aria-live="polite">
        <PlayCard key={card.id} text={card.body} />
      </div>
      <div className={styles.actions} ref={actions}>
        <button type="button" className="sg-btn sg-btn--ghost" onClick={next}>
          {t.skip}
        </button>
        <button type="button" className="sg-btn sg-btn--primary" onClick={next} data-main="">
          {t.done}
        </button>
      </div>
      <p className={styles.hint}>{t.challenge.skipNote}</p>
    </>
  );
}
