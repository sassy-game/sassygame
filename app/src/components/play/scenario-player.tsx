"use client";

import Link from "next/link";
import { useState } from "react";
import type { TimerBounds } from "@/domain/play/timer";
import { PlayCard } from "./play-card";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { ScenarioTimer } from "./scenario-timer";
import scenario from "./scenario.module.css";
import { fill, type GameTexts } from "./texts";
import { useKeepFocus } from "./use-keep-focus";
import type { SaveAction } from "./use-progress";
import { EmojiText } from "@/components/content/emoji-text";
import { VoluntaryNote } from "@/components/content/voluntary-note";
import { RateGame, type RateActions } from "./rate-game";

type Phase = { at: "intro" } | { at: "step"; i: number } | { at: "done" };

/**
 * One GAME ROOM scenario: the story, what you need and the rules, then the steps one at a time, with the timer below
 * the steps when the scenario has one. A signed-in player's position in the collection is saved on start and finish.
 */
export function ScenarioPlayer({
  index,
  title,
  tagline,
  intro,
  setup,
  rules,
  steps,
  timer,
  packHref,
  collectionHref,
  next,
  lockedAfter,
  t,
  saveAction,
  doneNote,
  rate,
}: {
  /** Position of the scenario in its collection (0-based). */
  index: number;
  title: string;
  tagline: string;
  intro: string;
  setup: string;
  rules: string[];
  steps: string[];
  timer: TimerBounds | null;
  packHref: string;
  collectionHref: string;
  /** The next playable scenario of the collection. */
  next: { href: string; title: string } | null;
  /** How many scenarios after this one stay locked (a preview). */
  lockedAfter: number;
  t: GameTexts;
  saveAction: SaveAction | null;
  /** Shown under the card of a finished scenario (an admin's try of a pack that is not live yet). */
  doneNote?: React.ReactNode;
  /** The stars on the finished card: `game` names the scenario on this phone, `action` saves them (null: an admin's try). */
  rate: { game: string; actions: RateActions | null };
}) {
  const [phase, setPhase] = useState<Phase>({ at: "intro" });
  const actions = useKeepFocus<HTMLDivElement>(phase.at === "step" ? phase.i : phase.at);
  const ts = t.scenarios;

  const save = (position: number) => {
    saveAction?.(position).catch(() => {});
  };
  const begin = () => {
    save(index);
    setPhase(steps.length > 0 ? { at: "step", i: 0 } : { at: "done" });
  };
  const finish = () => {
    save(index + 1);
    setPhase({ at: "done" });
  };

  let content: React.ReactNode;
  if (phase.at === "intro") {
    content = (
      <>
        <PlayBar exitHref={packHref} t={t} />
        <header className={scenario.head}>
          <span className={scenario.number} aria-hidden="true">
            {String(index + 1).padStart(2, "0")}
          </span>
          <h1 className={styles.introTitle}><EmojiText text={title} /></h1>
          {tagline && <p className={styles.introTagline}><EmojiText text={tagline} /></p>}
        </header>
        {intro && (
          <article className={`${styles.card} ${scenario.story}`} aria-labelledby="story-title">
            <h2 id="story-title" className={scenario.label}>
              {ts.story}
            </h2>
            <p className={scenario.storyText}><EmojiText text={intro} /></p>
          </article>
        )}
        {setup && (
          <section className={scenario.section} aria-labelledby="setup-title">
            <h2 id="setup-title" className={scenario.label}>
              {ts.setup}
            </h2>
            <p><EmojiText text={setup} /></p>
          </section>
        )}
        {rules.length > 0 && (
          <section className={scenario.section} aria-labelledby="rules-title">
            <h2 id="rules-title" className={scenario.label}>
              {ts.rules}
            </h2>
            <ul className={scenario.rules}>
              {rules.map((r, i) => (
                <li key={i}><EmojiText text={r} /></li>
              ))}
            </ul>
          </section>
        )}
        <p className={styles.consent}>{t.consent}</p>
        {timer && (
          <p className={styles.hint}>
            {t.timer.title}: {timer.min === timer.max ? fill(ts.minutesFixed, { n: timer.min }) : fill(ts.minutes, { min: timer.min, max: timer.max })}
          </p>
        )}
        <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={begin}>
          {ts.begin}
        </button>
      </>
    );
  } else if (phase.at === "step") {
    const i = phase.i;
    const last = i === steps.length - 1;
    content = (
      <>
        <PlayBar exitHref={packHref} t={{ ...t, progressLabel: ts.step }} n={i + 1} total={steps.length} steps />
        <p className={scenario.stepTitle}><EmojiText text={title} /></p>
        <div className={styles.stage} data-room="m" aria-live="polite">
          <PlayCard key={i} eyebrow={<span>{fill(ts.step, { n: i + 1, total: steps.length })}</span>} text={steps[i]} />
        </div>
        <div className={styles.actions} ref={actions}>
          <button type="button" className="sg-btn sg-btn--glass" onClick={() => setPhase(i === 0 ? { at: "intro" } : { at: "step", i: i - 1 })}>
            {t.back}
          </button>
          <button type="button" className="sg-btn sg-btn--white" onClick={() => (last ? finish() : setPhase({ at: "step", i: i + 1 }))} data-main="">
            {last ? ts.finish : t.next}
          </button>
        </div>
      </>
    );
  } else {
    content = (
      <>
        <PlayBar exitHref={packHref} t={t} />
        <div className={styles.stage}>
          <section className={`${styles.card} ${styles.endCard} ${styles.deal}`} aria-labelledby="scenario-done">
            <div className={styles.cardTop} />
            <div className={styles.cardBody}>
              <h2 id="scenario-done" className={styles.endTitle}>
                {ts.finished}
              </h2>
              <p className={styles.endText}>{ts.finishedText}</p>
              <RateGame game={rate.game} t={t.rate} actions={rate.actions} />
            </div>
          </section>
          {/* Maria, 20.12: the same box as on Home, after the stars and before the buttons */}
          <div className={styles.endAfter}>
            <VoluntaryNote look="box" title={ts.voluntary.title} text={ts.voluntary.text} />
            <div className={styles.endActions} ref={actions}>
              {next ? (
                <Link href={next.href} className="sg-btn sg-btn--white sg-btn--block" data-main="">
                  {ts.nextScenario}: <EmojiText text={next.title} />
                </Link>
              ) : lockedAfter > 0 ? (
                <>
                  <p className={styles.endText}>{fill(ts.lockedMore, { n: lockedAfter })}</p>
                  <Link href={packHref} className="sg-btn sg-btn--primary sg-btn--block" data-main="">
                    {t.locked.cta}
                  </Link>
                </>
              ) : null}
              <Link href={collectionHref} className="sg-btn sg-btn--glass sg-btn--block">
                {ts.all}
              </Link>
            </div>
          </div>
        </div>
        {doneNote}
      </>
    );
  }

  return (
    <div className={styles.screen}>
      {content}
      {phase.at !== "intro" && timer && <ScenarioTimer bounds={timer} t={t.timer} />}
    </div>
  );
}
