"use client";

import { useState } from "react";
import { Mark } from "@/components/brand/logo";
import { EdgeLight } from "@/components/play/edge-light";
import { SiteIcon } from "@/components/site/icons";
import styles from "./pack.module.css";
import { EmojiText } from "@/components/content/emoji-text";

type Texts = { preview: string; previewHint: string; more: string; locked: string };

const fillIn = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(v[k] ?? ""));

/**
 * The pack as a deck, and the deck is the preview: the top card shows the first free card; a tap shows the next one.
 * After the last free card comes a card back with the number of cards left (and a lock while the pack is not theirs).
 * Two cards behind it fan out once when the page opens. A small light runs along the top card's edge, as in play.
 */
export function PreviewDeck({ cards, left, locked, title, t }: { cards: string[]; left: number; locked: boolean; title: string; t: Texts }) {
  const [i, setI] = useState(0);
  const steps = cards.length + (left > 0 ? 1 : 0);
  const atBack = i >= cards.length;

  if (steps === 0) {
    return (
      <div className={styles.deck}>
        <span className="sg-card sg-card--back" />
        <span className="sg-card sg-card--back" />
        <span className={`sg-card ${styles.top} ${styles.cover}`}>
          <EdgeLight />
          <span className={styles.cardText}>{title}</span>
        </span>
      </div>
    );
  }

  return (
    <div className={styles.deck}>
      <span className="sg-card sg-card--back" />
      <span className="sg-card sg-card--back" />
      <button
        key={i}
        type="button"
        className={`sg-card ${atBack ? "sg-card--back" : ""} ${styles.top}`}
        aria-label={atBack ? `${fillIn(t.more, { n: left })}. ${locked ? t.locked : ""}` : fillIn(t.previewHint, { i: i + 1, n: cards.length })}
        onClick={() => setI((n) => (steps > 1 ? (n + 1) % steps : n))}
      >
        <EdgeLight />
        {atBack ? (
          <span className={styles.backFace}>
            {locked ? <SiteIcon name="lock" size={28} /> : <Mark size={40} />}
            <span className={styles.more}>{fillIn(t.more, { n: left })}</span>
            {locked && <span className={styles.foot}>{t.locked}</span>}
          </span>
        ) : (
          <>
            <span className={styles.cardText}><EmojiText text={cards[i]} /></span>
            <span className={styles.foot}>{fillIn(t.preview, { i: i + 1, n: cards.length })}</span>
          </>
        )}
      </button>
    </div>
  );
}
