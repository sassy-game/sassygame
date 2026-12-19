"use client";

import Link from "next/link";
import { useState } from "react";
import type { PhotoSource } from "@/components/photo/photos";
import type { PlayCard } from "@/domain/play/cards";
import { randomSeed } from "@/domain/play/deck";
import { NAME_MAX } from "@/domain/play/names";
import { resumeIndex } from "@/domain/play/preview";
import type { SavedGame } from "@/domain/play/saved";
import type { BoardProps } from "./board";
import { LockedNote } from "./end-screen";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import { QuestionsBoard } from "./questions-board";
import { fill, type GameTexts } from "./texts";
import { TurnsBoard } from "./turns-board";
import { type SaveAction, useProgress } from "./use-progress";
import { usePartners } from "./use-partners";
import { EmojiText } from "@/components/content/emoji-text";
import { RateGame, type RateActions } from "./rate-game";

export type CardKind = "questions" | "this_or_that" | "guess" | "challenge" | "surprise";

type Game = { start: number; seed: number; saved: SavedGame; round: number };

/** QUESTIONS in the admin's order; every CHALLENGES pack (whatever its kind) as one shuffled deck, turn by turn. */
function Board({ kind, ...props }: BoardProps & { kind: CardKind }) {
  return kind === "questions" ? <QuestionsBoard {...props} /> : <TurnsBoard {...props} />;
}

/**
 * Plays a card pack on one phone. Starts with the pack, the consent line and the optional partner names, offers to
 * continue where the players stopped, then hands over to the board of the pack's kind.
 * `cards` are only the playable ones (the server sliced off the locked ones); `saved` is a signed-in player's position.
 */
export function Player({
  kind,
  slug,
  title,
  tagline,
  cards,
  lockedCount,
  saved,
  packHref,
  t,
  saveAction,
  taskPhoto,
  endNote,
  rate,
}: {
  kind: CardKind;
  slug: string;
  title: string;
  tagline: string;
  cards: PlayCard[];
  lockedCount: number;
  saved: number | null;
  packHref: string;
  t: GameTexts;
  saveAction: SaveAction | null;
  taskPhoto: PhotoSource;
  /** Shown under the last card (an admin's try of a pack that is not live yet). */
  endNote?: React.ReactNode;
  /** The stars on the last card, when the whole deck can be played: `action` saves them (null: an admin's try). */
  rate?: { actions: RateActions | null };
}) {
  const { local, save } = useProgress(slug, saveAction);
  const { names, setName, name } = usePartners([t.names.partner1, t.names.partner2]);
  const [game, setGame] = useState<Game | null>(null);

  // A signed-in player continues from the server (any device), else from this phone.
  const resume = resumeIndex(saveAction ? (saved ?? local.p) : local.p, cards.length);

  const begin = (from: number) => {
    const fresh = from === 0;
    const seed = !fresh && local.seed !== undefined ? local.seed : randomSeed();
    save(from, { seed }, fresh);
    setGame((g) => ({ start: from, seed, saved: fresh ? {} : local, round: (g?.round ?? 0) + 1 }));
  };

  if (game) {
    return (
      <div className={styles.screen}>
        <Board
          key={game.round}
          kind={kind}
          cards={cards}
          start={game.start}
          seed={game.seed}
          saved={game.saved}
          t={t}
          name={name}
          lockedCount={lockedCount}
          packHref={packHref}
          exitHref={packHref}
          onProgress={(position, extra) => save(position, extra)}
          onRestart={() => begin(0)}
          taskPhoto={taskPhoto}
          endNote={endNote}
          rate={rate ? <RateGame game={slug} t={t.rate} actions={rate.actions} /> : undefined}
        />
      </div>
    );
  }

  // The card on the table when they stopped (the saved position is the index of the next card).
  const stoppedAt = resume === null ? 0 : resume + 1;

  return (
    <div className={styles.screen}>
      <PlayBar exitHref={packHref} t={t} />
      <section className={`${styles.card} ${styles.intro}`} aria-labelledby="play-title">
        <h1 id="play-title" className={styles.introTitle}>
          <EmojiText text={title} />
        </h1>
        {tagline && <p className={styles.introTagline}><EmojiText text={tagline} /></p>}
        <p className={styles.howTo}>{t.howTo[kind]}</p>
      </section>

      <p className={styles.consent}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
        {t.consent}
      </p>

      {cards.length === 0 ? (
        lockedCount > 0 ? (
          <LockedNote t={t} lockedCount={lockedCount} packHref={packHref} />
        ) : (
          <p className="sg-note">{t.empty}</p>
        )
      ) : (
        <>
          <fieldset className={styles.names}>
            <legend className={styles.namesTitle}>{t.names.title}</legend>
            <p className={styles.namesHint}>{t.names.hint}</p>
            <div className={styles.nameRow}>
              {([0, 1] as const).map((p) => (
                <div key={p} className={styles.nameField}>
                  <label htmlFor={`partner-${p}`}>{p === 0 ? t.names.first : t.names.second}</label>
                  <input
                    id={`partner-${p}`}
                    className="sg-input"
                    value={names[p]}
                    placeholder={p === 0 ? t.names.partner1 : t.names.partner2}
                    onChange={(e) => setName(p, e.target.value)}
                    maxLength={NAME_MAX}
                    autoComplete="off"
                    autoCapitalize="words"
                    enterKeyHint="done"
                  />
                </div>
              ))}
            </div>
          </fieldset>

          <div className={styles.stack}>
            {resume !== null && <p className={styles.hint}>{fill(t.continueAt, { n: stoppedAt, total: cards.length })}</p>}
            {resume !== null ? (
              <div className={styles.actions}>
                <button type="button" className="sg-btn sg-btn--glass" onClick={() => begin(0)}>
                  {t.restart}
                </button>
                <button type="button" className="sg-btn sg-btn--white" onClick={() => begin(resume)}>
                  {t.continue}
                </button>
              </div>
            ) : (
              <button type="button" className="sg-btn sg-btn--white sg-btn--block" onClick={() => begin(0)}>
                {t.start}
              </button>
            )}
          </div>
        </>
      )}

      {cards.length === 0 && (
        <Link href={packHref} className="sg-btn sg-btn--glass sg-btn--block">
          {t.backToPack}
        </Link>
      )}
    </div>
  );
}
