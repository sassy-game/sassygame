"use client";

import { useState } from "react";
import { cardsLeft, currentCard, deckDone, draw, newDeck, randomSeed, reshuffle } from "@/domain/play/deck";
import { turnOf } from "@/domain/play/turns";
import type { BoardProps } from "./board";
import { LockedNote } from "./end-screen";
import { photo, TASK } from "@/components/photo/photos";
import { CardBack, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

/**
 * SURPRISE: draw a random card, no repeats until the deck is used up, then reshuffle. The draw (a card flip) is the
 * player's one motion moment. `start` is how many cards were already drawn from the deck of `seed`.
 */
export function SurpriseBoard({ cards, start, seed, t, name, lockedCount, packHref, exitHref, onProgress }: BoardProps) {
  const [deck, setDeck] = useState(() => newDeck(cards.length, seed, start));
  const actions = useKeepFocus<HTMLDivElement>(deck.drawn);
  const ts = t.surprise;
  const current = currentCard(deck);
  const done = deckDone(deck);
  const left = cardsLeft(deck);

  const drawOne = () => {
    const next = draw(deck);
    setDeck(next);
    onProgress(next.drawn);
  };
  const again = () => {
    const nextSeed = randomSeed();
    const next = reshuffle(deck, nextSeed);
    setDeck(next);
    onProgress(0, { seed: nextSeed });
  };

  return (
    <>
      <PlayBar exitHref={exitHref} t={t} n={deck.drawn > 0 ? deck.drawn : undefined} total={cards.length} />
      <div className={`${styles.stage} ${styles.pile}`} data-left={Math.min(left, 3)} aria-live="polite">
        {current === null ? (
          <CardBack label={fill(ts.deckLabel, { n: left })} title={fill(ts.left, { n: left })} />
        ) : (
          <PlayCard
            key={`${deck.order.join(".")}:${deck.drawn}`}
            motion="flip"
            variant="photo"
            photo={photo(TASK)}
            eyebrow={<span>{fill(ts.draws, { name: name(turnOf(deck.drawn - 1)) })}</span>}
            text={cards[current].body}
            foot={done ? ts.empty : fill(ts.left, { n: left })}
          />
        )}
      </div>
      <div className={styles.stack} ref={actions}>
        {done ? (
          <>
            {lockedCount > 0 && <LockedNote t={t} lockedCount={lockedCount} packHref={packHref} />}
            <button type="button" className={`sg-btn ${lockedCount > 0 ? "sg-btn--glass" : "sg-btn--white"} sg-btn--block`} onClick={again} data-main="">
              {ts.reshuffle}
            </button>
          </>
        ) : (
          <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={drawOne} data-main="">
            {current === null ? ts.draw : ts.drawNext}
          </button>
        )}
      </div>
    </>
  );
}
