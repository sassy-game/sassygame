"use client";

import { useMemo, useState } from "react";
import { deckMode, isDeed } from "@/domain/play/cards";
import { deckOrder } from "@/domain/play/deck";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { DeckCard, LevelDots, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";
import { useSwipe } from "./use-swipe";

/**
 * A card pack on one phone, as Maria put it on 20.12: one plain deck, Back and Next (or a swipe), no names and no turns.
 * QUESTIONS keep the pack's order (light → deep). CHALLENGES mix questions, choices (A or B, talked over) and red deed
 * cards: the deed cards come at their place in the pack (Maria, 21.12), the rest is shuffled around them (seeded, so a
 * reload keeps the order). When Next brings a deed card, the screen turns red and the card turns over. `start` is the
 * index in the deck's order.
 */
export function DeckBoard({ world, cards, start, seed, t, lockedCount, packHref, exitHref, onProgress, onRestart, endNote, rate }: BoardProps & { world: "questions" | "games" }) {
  const order = useMemo(
    () => (world === "games" ? deckOrder(cards.map((c) => isDeed(deckMode(c))), seed) : cards.map((_, i) => i)),
    [world, cards, seed],
  );
  const [at, setAt] = useState(() => ({ index: Math.min(Math.max(0, start), cards.length), forward: true }));
  const { index, forward } = at;
  const actions = useKeepFocus<HTMLDivElement>(index);
  const go = (next: number) => {
    if (next < 0 || next > cards.length) return;
    setAt({ index: next, forward: next > index });
    onProgress(next);
  };
  const swipe = useSwipe(() => go(index + 1), () => go(index - 1));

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

  const card = cards[order[index]];
  const red = world === "games" && isDeed(deckMode(card));
  return (
    <>
      <div className={styles.redWash} data-on={red ? "" : undefined} aria-hidden="true" />
      <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />
      <div className={styles.stage} data-swipe="" aria-live="polite" {...swipe}>
        {world === "games" ? (
          <DeckCard key={card.id} card={card} t={t.deck} turn={forward} />
        ) : (
          <PlayCard
            key={card.id}
            eyebrow={
              <span className={styles.level}>
                <LevelDots level={card.level} />
                {fill(t.questions.level, { n: card.level })}
              </span>
            }
            text={card.body}
          />
        )}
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
