"use client";

import { useState } from "react";
import { hasOptions, type PlayCard as Card } from "@/domain/play/cards";
import { emptyScores, leader, scoreGuess, type Choice, type Scores } from "@/domain/play/scoring";
import { guessRoles } from "@/domain/play/turns";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { CardBack, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

type Step =
  // With options A/B: answer in secret, pass the phone, guess, reveal.
  | { step: "answer" }
  | { step: "pass"; answer: Choice }
  | { step: "guess"; answer: Choice }
  | { step: "reveal"; answer: Choice; guess: Choice }
  // An open question: the guess and the answer are said aloud; the answerer marks the guess right or wrong.
  | { step: "open" }
  | { step: "mark" }
  | { step: "result"; right: boolean };

const option = (card: Card, c: Choice) => (c === "a" ? card.a : card.b);

/** GUESS: one partner answers in secret, the other guesses, then reveal. Roles swap every card; a right guess scores. */
export function GuessBoard({ cards, start, t, name, saved, lockedCount, packHref, exitHref, onProgress, onRestart }: BoardProps) {
  const [index, setIndex] = useState(start);
  const [scores, setScores] = useState<Scores>(() => (start > 0 && saved.scores ? saved.scores : emptyScores()));
  const card = cards[index] as Card | undefined;
  const firstStep = (c: Card | undefined): Step => (c && !hasOptions(c) ? { step: "open" } : { step: "answer" });
  const [step, setStep] = useState<Step>(() => firstStep(card));
  const actions = useKeepFocus<HTMLDivElement>(`${index}:${step.step}`);
  const tg = t.guess;

  const advance = (nextScores: Scores) => {
    setScores(nextScores);
    setIndex(index + 1);
    setStep(firstStep(cards[index + 1]));
    onProgress(index + 1, { scores: nextScores });
  };

  const board = (shown: Scores) => (
    <dl className={styles.scores} aria-label={tg.scores}>
      {([0, 1] as const).map((p) => (
        <div key={p} className={styles.score}>
          <dt>{name(p)}</dt>
          <dd>{shown[p]}</dd>
        </div>
      ))}
    </dl>
  );

  if (!card) {
    const top = leader(scores);
    return (
      <>
        <PlayBar exitHref={exitHref} t={t} />
        <div ref={actions}>
          <EndScreen t={t} lockedCount={lockedCount} packHref={packHref} onRestart={onRestart}>
            {board(scores)}
            <p className={styles.result}>{top === null ? tg.tie : fill(tg.winner, { name: name(top) })}</p>
          </EndScreen>
        </div>
      </>
    );
  }

  const { answerer, guesser } = guessRoles(index);
  const roles = fill(tg.roles, { answerer: name(answerer), guesser: name(guesser) });
  const question = (key: string, children?: React.ReactNode, foot?: React.ReactNode) => (
    <PlayCard key={key} motion={key === card.id ? "deal" : "none"} eyebrow={<span>{roles}</span>} text={card.body} foot={foot}>
      {children}
    </PlayCard>
  );
  const optionButtons = (onPick: (c: Choice) => void) => (
    <div className={styles.choiceButtons}>
      <button type="button" className={`sg-btn sg-btn--quiet ${styles.choice}`} onClick={() => onPick("a")} data-main="">
        {card.a}
      </button>
      <button type="button" className={`sg-btn sg-btn--quiet ${styles.choice}`} onClick={() => onPick("b")}>
        {card.b}
      </button>
    </div>
  );
  const skip = (
    <button type="button" className={`sg-btn sg-btn--ghost ${styles.skip}`} onClick={() => advance(scores)}>
      {t.skip}
    </button>
  );

  let stage: React.ReactNode;
  let buttons: React.ReactNode;
  let shown = scores;

  switch (step.step) {
    case "answer":
      stage = question(card.id);
      buttons = (
        <>
          <p className={styles.prompt}>{fill(tg.answer, { name: name(answerer) })}</p>
          {optionButtons((answer) => setStep({ step: "pass", answer }))}
          {skip}
        </>
      );
      break;
    case "pass":
      stage = <CardBack title={t.pass.title} text={fill(t.pass.to, { name: name(guesser) })} hint={t.pass.hint} />;
      buttons = (
        <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={() => setStep({ step: "guess", answer: step.answer })} data-main="">
          {t.ready}
        </button>
      );
      break;
    case "guess":
      stage = question(`${card.id}:guess`);
      buttons = (
        <>
          <p className={styles.prompt}>{fill(tg.guessPrompt, { name: name(answerer) })}</p>
          {optionButtons((guess) => setStep({ step: "reveal", answer: step.answer, guess }))}
        </>
      );
      break;
    case "reveal": {
      const right = step.answer === step.guess;
      shown = scoreGuess(scores, guesser, right);
      stage = question(
        `${card.id}:reveal`,
        <dl className={styles.reveal}>
          <div className={styles.revealRow}>
            <dt>{tg.answered}</dt>
            <dd>{option(card, step.answer)}</dd>
          </div>
          <div className={styles.revealRow}>
            <dt>{tg.guessed}</dt>
            <dd>{option(card, step.guess)}</dd>
          </div>
        </dl>,
        <span className={styles.verdict} data-good={right ? "" : undefined}>
          {right ? tg.gotIt : tg.missed}
        </span>,
      );
      buttons = (
        <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={() => advance(shown)} data-main="">
          {t.next}
        </button>
      );
      break;
    }
    case "open":
      stage = question(card.id);
      buttons = (
        <>
          <p className={styles.hint}>{fill(tg.openThink, { answerer: name(answerer) })}</p>
          <p className={styles.prompt}>{fill(tg.openGuess, { guesser: name(guesser) })}</p>
          <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={() => setStep({ step: "mark" })} data-main="">
            {tg.openSaid}
          </button>
          {skip}
        </>
      );
      break;
    case "mark":
      stage = question(`${card.id}:mark`);
      buttons = (
        <>
          <p className={styles.hint}>{fill(tg.openReveal, { answerer: name(answerer) })}</p>
          <p className={styles.prompt}>{fill(tg.openAsk, { guesser: name(guesser) })}</p>
          <div className={styles.choiceButtons}>
            <button type="button" className="sg-btn sg-btn--primary" onClick={() => setStep({ step: "result", right: true })} data-main="">
              {tg.right}
            </button>
            <button type="button" className="sg-btn sg-btn--quiet" onClick={() => setStep({ step: "result", right: false })}>
              {tg.wrong}
            </button>
          </div>
        </>
      );
      break;
    case "result":
      shown = scoreGuess(scores, guesser, step.right);
      stage = question(
        `${card.id}:result`,
        undefined,
        <span className={styles.verdict} data-good={step.right ? "" : undefined}>
          {step.right ? tg.gotIt : tg.missed}
        </span>,
      );
      buttons = (
        <button type="button" className="sg-btn sg-btn--primary sg-btn--block" onClick={() => advance(shown)} data-main="">
          {t.next}
        </button>
      );
      break;
  }

  return (
    <>
      <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />
      {board(shown)}
      <div className={styles.stage} data-room="l" aria-live="polite">
        {stage}
      </div>
      <div className={styles.stack} ref={actions}>
        {buttons}
      </div>
    </>
  );
}
