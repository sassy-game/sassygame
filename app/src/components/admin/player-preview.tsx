"use client";

import { useSyncExternalStore } from "react";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { LevelDots, PlayCard } from "@/components/play/play-card";
import play from "@/components/play/play.module.css";
import { fill } from "@/components/play/texts";
import type { PackKind } from "@/domain/game-kinds";
import { hasOptions, isSurpriseCard, toPlayCard, type PlayCard as Card } from "@/domain/play/cards";
import { fitStyle } from "@/domain/play/text";
import type { Locale } from "@/i18n/config";
import { game } from "@/i18n/dict/game";
import { hasLocale } from "@/i18n/field";
import styles from "./admin.module.css";
import { cardPreview, type PreviewCard } from "./card-preview";

const LANG = { et: "ET", en: "EN", ru: "RU" } as const;
const LANG_NAME = { et: "eesti", en: "inglise", ru: "vene" } as const;

/**
 * "Nii näeb mängija" (admin-f.md 4.7): a card as the player sees it, F's glass card over the pack's photo, in F's night
 * whatever the admin's theme. It follows the card table: the card the focus is in, as it is typed, in the language of
 * the field (or the one picked over the table); the arrows step through the cards.
 */
export function PlayerPreview({
  packId,
  kind,
  photo,
  taskPhoto,
  initial,
}: {
  packId: string;
  kind: PackKind;
  photo: PhotoSource;
  /** The photo behind a task card (Pildid). */
  taskPhoto: PhotoSource;
  initial: PreviewCard[];
}) {
  const live = useSyncExternalStore(cardPreview.subscribe, cardPreview.get, () => null);
  const state = live?.packId === packId ? live : null;
  const cards = state?.cards ?? initial;
  const lang: Locale = state?.lang ?? "et";
  const i = Math.max(0, state?.key ? cards.findIndex((c) => c.key === state.key) : 0);

  if (!cards.length) return <p className={styles.hint}>Siia tuleb esimene kaart, kui see on kirjas.</p>;
  const raw = cards[i];
  const card = toPlayCard({ id: raw.key, type: raw.type, level: raw.level, body: raw.body, optionA: raw.optionA, optionB: raw.optionB }, lang);
  const needs = raw.type === "choice" ? (["optionA", "optionB"] as const) : (["body"] as const);
  const untranslated = lang !== "et" && needs.some((f) => !hasLocale(raw[f], lang) && hasLocale(raw[f], "et"));
  const go = (d: number) => {
    const next = cards[i + d];
    if (next) cardPreview.show(packId, next.key);
  };

  return (
    <figure className={styles.playerLook}>
      <figcaption className={styles.playerHead}>
        <button type="button" className="sg-btn sg-btn--ghost" aria-label="Eelmine kaart" disabled={!state || i === 0} onClick={() => go(-1)}>
          ‹
        </button>
        <span className={styles.hint} aria-live="polite">
          Kaart {i + 1} / {cards.length} · {LANG[lang]}
        </span>
        <button type="button" className="sg-btn sg-btn--ghost" aria-label="Järgmine kaart" disabled={!state || i === cards.length - 1} onClick={() => go(1)}>
          ›
        </button>
      </figcaption>
      <div className={`${styles.night} ${styles.playerFrame}`}>
        <Photo photo={photo} className={styles.playerPhoto} sizes="360px" />
        <Shown kind={kind} card={card} lang={lang} taskPhoto={taskPhoto} />
      </div>
      {untranslated ? <p className={styles.hint}>Kaardil pole {LANG_NAME[lang]} teksti: mängija näeb eesti keelt.</p> : null}
    </figure>
  );
}

/** The card the way its pack's board draws it, without the players' names. */
function Shown({ kind, card, lang, taskPhoto }: { kind: PackKind; card: Card; lang: Locale; taskPhoto: PhotoSource }) {
  const t = game[lang];
  const options = (
    <span className={play.options}>
      <span className={play.optionText} style={fitStyle(`${card.a} ${card.b}`)}>
        {card.a}
      </span>
      <span className={play.or}>{t.thisOrThat.or}</span>
      <span className={play.optionText} style={fitStyle(`${card.a} ${card.b}`)}>
        {card.b}
      </span>
    </span>
  );
  if (kind === "surprise" || (kind === "this_or_that" && isSurpriseCard(card))) {
    const eyebrow = kind === "this_or_that" ? <span className={play.surpriseLabel}>{t.thisOrThat.surprise}</span> : undefined;
    return <PlayCard motion="none" variant="photo" photo={taskPhoto} eyebrow={eyebrow} text={card.body} />;
  }
  if (kind === "this_or_that") {
    const lead = card.body ? <span className={play.lead} style={fitStyle(card.body)}>{card.body}</span> : undefined;
    return (
      <PlayCard motion="none" variant="solid" eyebrow={lead}>
        {options}
      </PlayCard>
    );
  }
  if (kind === "questions") {
    const level = (
      <span className={play.level}>
        <LevelDots level={card.level} />
        {fill(t.questions.level, { n: card.level })}
      </span>
    );
    return <PlayCard motion="none" eyebrow={level} text={card.body} />;
  }
  if (kind === "guess" && hasOptions(card)) {
    return (
      <PlayCard motion="none" text={card.body}>
        {options}
      </PlayCard>
    );
  }
  return <PlayCard motion="none" text={card.body} />;
}
