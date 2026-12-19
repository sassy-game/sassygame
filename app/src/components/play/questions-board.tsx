"use client";

import { useState } from "react";
import { turnOf } from "@/domain/play/turns";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { LevelDots, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

/** QUESTIONS: one card at a time in the pack's order (light → deep), Back and Next. */
export function QuestionsBoard({ cards, start, t, name, lockedCount, packHref, exitHref, onProgress, onRestart, endNote, rate }: BoardProps) {
  const [index, setIndex] = useState(start);
  const actions = useKeepFocus<HTMLDivElement>(index);
  const go = (next: number) => {
    setIndex(next);
    onProgress(next);
  };

  if (index >= cards.length) {
    return (
      <>
        <PlayBar exitHref={exitHref} t={t} />
        <div ref={actions}>
          <EndScreen t={t} lockedCount={lockedCount} packHref={packHref} onRestart={onRestart}>
            {rate}
          </EndScreen>
          {endNote}
        </div>
      </>
    );
  }

  const card = cards[index];
  return (
    <>
      <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />
      <div className={styles.stage} aria-live="polite">
        <PlayCard
          key={card.id}
          eyebrow={
            <span className={styles.level}>
              <LevelDots level={card.level} />
              {fill(t.questions.level, { n: card.level })}
            </span>
          }
          text={card.body}
          foot={fill(t.questions.asks, { name: name(turnOf(index)) })}
        />
      </div>
      <div className={styles.actions} ref={actions}>
        <button type="button" className="sg-btn sg-btn--glass" onClick={() => go(index - 1)} disabled={index === 0}>
          {t.back}
        </button>
        <button type="button" className="sg-btn sg-btn--white" onClick={() => go(index + 1)} data-main="">
          {t.next}
        </button>
      </div>
    </>
  );
}
