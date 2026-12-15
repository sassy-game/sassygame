"use client";

import { useState } from "react";
import { isSurpriseCard, type PlayCard as Card } from "@/domain/play/cards";
import { addRound, emptyTally, isMatch, type Choice, type Tally } from "@/domain/play/scoring";
import { fitStyle } from "@/domain/play/text";
import type { BoardProps } from "./board";
import { EndScreen } from "./end-screen";
import { photo, TASK } from "@/components/photo/photos";
import { CardBack, ChoiceButtons, PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { fill } from "./texts";
import { useKeepFocus } from "./use-keep-focus";

type Step =
  | { step: "first" }
  | { step: "pass"; first: Choice }
  | { step: "second"; first: Choice }
  | { step: "both"; first: Choice; second: Choice }
  | { step: "reveal"; first: Choice; second: Choice };

const option = (card: Card, c: Choice) => (c === "a" ? card.a : card.b);

/**
 * THIS OR THAT: the first partner picks in secret, passes the phone, the second picks, then both choices are shown at
 * once. "task" cards are SURPRISE CARDS with just "Done". The match count stays on the phone.
 */
export function ThisOrThatBoard({ cards, start, t, name, saved, lockedCount, packHref, exitHref, onProgress, onRestart }: BoardProps) {
  const [index, setIndex] = useState(start);
  const [step, setStep] = useState<Step>({ step: "first" });
  const [tally, setTally] = useState<Tally>(() => (start > 0 && saved.tally ? saved.tally : emptyTally()));
  const actions = useKeepFocus<HTMLDivElement>(`${index}:${step.step}`);
  const tt = t.thisOrThat;

  const advance = (nextTally: Tally) => {
    setTally(nextTally);
    setIndex(index + 1);
    setStep({ step: "first" });
    onProgress(index + 1, { tally: nextTally });
  };

  if (index >= cards.length) {
    return (
      <>
        <PlayBar exitHref={exitHref} t={t} />
        <div ref={actions}>
          <EndScreen t={t} lockedCount={lockedCount} packHref={packHref} onRestart={onRestart}>
            {tally.rounds > 0 && <p className={styles.result}>{fill(tt.matches, { n: tally.matches, total: tally.rounds })}</p>}
          </EndScreen>
        </div>
      </>
    );
  }

  const card = cards[index];
  const bar = <PlayBar exitHref={exitHref} t={t} n={index + 1} total={cards.length} />;

  if (isSurpriseCard(card)) {
    return (
      <>
        {bar}
        <div className={styles.stage} aria-live="polite">
          <PlayCard key={card.id} variant="photo" photo={photo(TASK)} eyebrow={<span className={styles.surpriseLabel}>{tt.surprise}</span>} text={card.body} />
        </div>
        <div className={styles.actions} ref={actions}>
          <button type="button" className="sg-btn sg-btn--white" onClick={() => advance(tally)} data-main="">
            {t.done}
          </button>
        </div>
      </>
    );
  }

  // One size for both options (the one that fits the longer word), so neither looks like the lesser choice.
  const optionsFit = fitStyle(`${card.a} ${card.b}`);
  const choices = (
    <span className={styles.options}>
      <span className={styles.optionText} style={optionsFit}>
        {card.a}
      </span>
      <span className={styles.or}>{tt.or}</span>
      <span className={styles.optionText} style={optionsFit}>
        {card.b}
      </span>
    </span>
  );

  let stage: React.ReactNode;
  let buttons: React.ReactNode;

  if (step.step === "first" || step.step === "second") {
    const who = step.step === "first" ? 0 : 1;
    const pick = (c: Choice) => (step.step === "first" ? setStep({ step: "pass", first: c }) : setStep({ step: "both", first: step.first, second: c }));
    stage = (
      <PlayCard key={`${card.id}:${who}`} variant="solid" eyebrow={card.body ? <span className={styles.lead} style={fitStyle(card.body)}>{card.body}</span> : undefined}>
        {choices}
      </PlayCard>
    );
    buttons = (
      <>
        <p className={styles.prompt}>{fill(tt.pick, { name: name(who) })}</p>
        <ChoiceButtons a={card.a} b={card.b} onPick={pick} />
        {step.step === "first" && (
          <button type="button" className={`sg-btn sg-btn--glass ${styles.skip}`} onClick={() => advance(tally)}>
            {t.skip}
          </button>
        )}
      </>
    );
  } else if (step.step === "pass") {
    stage = <CardBack title={t.pass.title} text={fill(t.pass.to, { name: name(1) })} hint={t.pass.hint} />;
    buttons = (
      <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={() => setStep({ step: "second", first: step.first })} data-main="">
        {t.ready}
      </button>
    );
  } else if (step.step === "both") {
    stage = <CardBack title={tt.both} hint={tt.bothHint} />;
    buttons = (
      <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={() => setStep({ step: "reveal", first: step.first, second: step.second })} data-main="">
        {tt.show}
      </button>
    );
  } else {
    const match = isMatch(step.first, step.second);
    stage = (
      <PlayCard
        key={`${card.id}:reveal`}
        variant="solid"
        motion="none"
        eyebrow={card.body ? <span className={styles.lead} style={fitStyle(card.body)}>{card.body}</span> : undefined}
        foot={<span className={styles.verdict} data-good={match ? "" : undefined}>{match ? tt.match : tt.differ}</span>}
      >
        <dl className={styles.reveal}>
          {([0, 1] as const).map((p) => (
            <div key={p} className={styles.revealRow}>
              <dt>{name(p)}</dt>
              <dd>{option(card, p === 0 ? step.first : step.second)}</dd>
            </div>
          ))}
        </dl>
      </PlayCard>
    );
    buttons = (
      <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={() => advance(addRound(tally, step.first, step.second))} data-main="">
        {t.next}
      </button>
    );
  }

  return (
    <>
      {bar}
      <div className={styles.stage} data-room="m" aria-live="polite">
        {stage}
      </div>
      <div className={styles.stack} ref={actions}>
        {buttons}
      </div>
    </>
  );
}
