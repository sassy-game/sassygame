"use client";

import { useMemo, useState } from "react";
import { turnMode } from "@/domain/play/cards";
import { shuffledOrder } from "@/domain/play/deck";
import { other, turnOf } from "@/domain/play/turns";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { CardBack, ChoiceButtons, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

/**
 * CHALLENGES (every pack of the games world), as the owner asked on 16.12: one phone goes round, turn by turn, and each
 * card is for whoever's turn it is. The deck comes shuffled (seeded, so a reload keeps the order), with questions
 * (answered aloud), choices (pick one of two) and surprises (an action, closed until the player opens it). Skipping is
 * always fine. `start` is the index in the shuffled order.
 */
export function TurnsBoard({ cards, start, seed, t, name, lockedCount, packHref, exitHref, onProgress, onRestart, taskPhoto, endNote, rate }: BoardProps) {
  const order = useMemo(() => shuffledOrder(cards.length, seed), [cards.length, seed]);
  const [index, setIndex] = useState(() => Math.min(Math.max(0, start), cards.length));
  const [picked, setPicked] = useState<"a" | "b" | null>(null);
  const [opened, setOpened] = useState(false);
  const actions = useKeepFocus<HTMLDivElement>(`${index}:${opened}`);
  const tt = t.turns;

  const next = () => {
    setIndex(index + 1);
    setPicked(null);
    setOpened(false);
    onProgress(index + 1);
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

  const card = cards[order[index]];
  const mode = turnMode(card);
  const who = turnOf(index);
  const label = <span className={styles.surpriseLabel}>{tt[mode]}</span>;
  const closed = mode === "surprise" && !opened;

  let main: { label: string; onClick: () => void; disabled?: boolean };
  if (closed) main = { label: tt.open, onClick: () => setOpened(true) };
  else if (mode === "choice") main = { label: tt.picked, onClick: next, disabled: picked === null };
  else main = { label: mode === "surprise" ? t.done : tt.answered, onClick: next };

  return (
    <>
      <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />
      <p className={styles.turn} data-partner={who}>
        <span className={styles.turnDot} aria-hidden="true" />
        {fill(t.turn, { name: name(who) })}
      </p>
      <div className={styles.stage} data-room="m" aria-live="polite">
        {closed ? (
          <button type="button" className={styles.cardButton} onClick={() => setOpened(true)} aria-label={`${tt.surprise}. ${tt.tapToOpen}`}>
            <CardBack title={tt.surprise} text={tt.tapToOpen} hint={fill(tt.onlyFor, { name: name(who), other: name(other(who)) })} />
          </button>
        ) : mode === "surprise" ? (
          <PlayCard key={`${card.id}:open`} motion="flip" variant="photo" photo={taskPhoto} eyebrow={label} text={card.body} />
        ) : mode === "choice" ? (
          <PlayCard key={card.id} variant="solid" eyebrow={label} text={card.body || undefined}>
            <ChoiceButtons a={card.a} b={card.b} picked={picked} onPick={setPicked} />
          </PlayCard>
        ) : (
          <PlayCard key={card.id} eyebrow={label} text={card.body} />
        )}
      </div>
      <div className={styles.actions} ref={actions}>
        <button type="button" className="sg-btn sg-btn--glass" onClick={next}>
          {t.skip}
        </button>
        <button type="button" className="sg-btn sg-btn--white" onClick={main.onClick} disabled={main.disabled} data-main="">
          {main.label}
        </button>
      </div>
      <p className={styles.hint}>{fill(t.pass.to, { name: name(other(who)) })}</p>
    </>
  );
}
