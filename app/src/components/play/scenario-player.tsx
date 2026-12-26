"use client";

import Link from "next/link";
import { useState } from "react";
import type { Duration } from "@/domain/play/duration";
import { paragraphs } from "@/domain/play/text";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import scenario from "./scenario.module.css";
import { fill, minutesLabel, type GameTexts } from "./texts";
import { useKeepFocus } from "./use-keep-focus";
import type { SaveAction } from "./use-progress";
import { EmojiText } from "@/components/content/emoji-text";
import { VoluntaryNote } from "@/components/content/voluntary-note";
import { RateGame, type RateActions } from "./rate-game";

type Phase = { at: "intro" | "text" | "done" };

/**
 * One GAME ROOM scenario: the story, what you need and the rules, then the scenario itself on a page of the same look, as
 * one plain text (Maria, 26.12: no step cards and no timer). A signed-in player's position in the collection is saved on
 * start and finish.
 */
export function ScenarioPlayer({
  index,
  title,
  tagline,
  intro,
  setup,
  rules,
  text,
  duration,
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
  /** The scenario itself; an empty line starts a new paragraph. */
  text: string;
  duration: Duration | null;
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
  const head = useKeepFocus<HTMLElement>(phase.at);
  const actions = useKeepFocus<HTMLDivElement>(phase.at);
  const ts = t.scenarios;

  const save = (position: number) => {
    saveAction?.(position).catch(() => {});
  };
  // each page is read from its top: the button that leads to the next one sits at the end of a long text
  const go = (to: Phase) => {
    setPhase(to);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  const begin = () => {
    save(index);
    go({ at: text.trim() ? "text" : "done" });
  };
  const finish = () => {
    save(index + 1);
    go({ at: "done" });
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
        {duration && (
          <p className={styles.hint}>
            {ts.duration}: {minutesLabel(ts, duration)}
          </p>
        )}
        <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={begin}>
          {ts.begin}
        </button>
      </>
    );
  } else if (phase.at === "text") {
    content = (
      <>
        <PlayBar exitHref={packHref} t={t} />
        {/* the focus goes to the title, not to "finish": a screen reader goes on with the text */}
        <header className={scenario.head} ref={head}>
          <h1 className={styles.introTitle} tabIndex={-1} data-main=""><EmojiText text={title} /></h1>
        </header>
        <article className={`${styles.card} ${scenario.story} ${scenario.body}`}>
          {paragraphs(text).map((p, i) => (
            <p key={i}><EmojiText text={p} /></p>
          ))}
        </article>
        <div className={styles.actions}>
          <button type="button" className="sg-btn sg-btn--glass" onClick={() => go({ at: "intro" })}>
            {t.back}
          </button>
          <button type="button" className="sg-btn sg-btn--white" onClick={finish}>
            {ts.finish}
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

  return <div className={styles.screen}>{content}</div>;
}
