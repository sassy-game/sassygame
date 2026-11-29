"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent, type RefObject } from "react";
import type { CellField } from "@/domain/admin/card-cells";
import type { CardType } from "@/domain/game-kinds";
import desk from "./admin.module.css";
import styles from "./card-table.module.css";

// The phone's card input (docs/design/admin.md 7, `CardComposer`): at the bottom of the screen while the cards are in
// view, in place of the tab bar, and kept just above the keyboard (visualViewport). The level on the left (a tap moves
// it on), the Estonian text, "Lisa" on the right; Enter on the keyboard adds the card too, and the field keeps the
// focus for the next one. A choice card has two fields, A and B. The table makes and saves the card.

const PHONE = "(max-width: 767px)";
const subscribe = (fn: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
/** True on a phone-sized screen (the admin's phone layout). */
export const usePhoneLayout = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(PHONE).matches,
    () => false,
  );

type Texts = Partial<Record<CellField, string>>;

export function CardComposer({
  types,
  typeLabels,
  level: startLevel,
  watch,
  onAdd,
}: {
  types: CardType[];
  typeLabels: Record<string, string>;
  /** the level the next card starts at (the last card's) */
  level: number;
  /** the cards: the composer shows while they are on screen */
  watch: RefObject<HTMLElement | null>;
  onAdd: (type: CardType, level: number, texts: Texts) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLTextAreaElement>(null);
  const second = useRef<HTMLTextAreaElement>(null);
  const [type, setType] = useState<CardType>(types[0] ?? "question");
  const [level, setLevel] = useState<number | null>(null);
  const [texts, setTexts] = useState<Texts>({});
  const [inView, setInView] = useState(false);
  const [focused, setFocused] = useState(false);

  const choice = type === "choice";
  const fields: CellField[] = choice ? ["optionA", "optionB"] : ["body"];
  const lv = level ?? startLevel;
  const typed = fields.some((f) => texts[f]?.trim());
  const whole = fields.every((f) => texts[f]?.trim());
  const show = inView || focused || typed;

  // shown while the cards are on screen (or while something is being written)
  useEffect(() => {
    const el = watch.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting));
    io.observe(el);
    // and once the page has its final layout (the observer's first answer can come before that)
    const raf = requestAnimationFrame(() => {
      const r = el.getBoundingClientRect();
      setInView(r.bottom > 0 && r.top < window.innerHeight);
    });
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [watch]);

  // in place of the tab bar; the page keeps room for it at the bottom
  useEffect(() => {
    const el = bar.current;
    if (!show || !el) return;
    const body = document.body;
    body.dataset.composer = "";
    const ro = new ResizeObserver(() => body.style.setProperty("--composer-h", `${el.offsetHeight}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      delete body.dataset.composer;
      body.style.removeProperty("--composer-h");
    };
  }, [show]);

  // above the on-screen keyboard: the visual viewport is shorter than the layout one while it is up
  useEffect(() => {
    const vv = window.visualViewport;
    const el = bar.current;
    if (!vv || !el || !show) return;
    const place = () => {
      const below = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
      el.style.transform = below > 1 ? `translateY(${-below}px)` : "";
    };
    place();
    vv.addEventListener("resize", place);
    vv.addEventListener("scroll", place);
    return () => {
      vv.removeEventListener("resize", place);
      vv.removeEventListener("scroll", place);
      el.style.transform = "";
    };
  }, [show]);

  const add = () => {
    if (!whole) {
      (fields.find((f) => !texts[f]?.trim()) === "optionB" ? second : first).current?.focus();
      return;
    }
    onAdd(type, lv, Object.fromEntries(fields.map((f) => [f, texts[f]!.trim()])));
    setTexts({});
    first.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, f: CellField) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (f === "optionA") second.current?.focus();
    else add();
  };

  // a tap on the composer's buttons keeps the focus (and the keyboard) in the field
  const keepFocus = (e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" && focused) e.preventDefault();
  };

  const placeholder = (f: CellField) => (f === "optionA" ? "Variant A" : f === "optionB" ? "Variant B" : type === "guess" ? "Küsimus eesti keeles" : "Uus kaart eesti keeles");

  return (
    <div
      ref={bar}
      className={styles.composer}
      hidden={!show}
      role="group"
      aria-label="Uus kaart"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
      {types.length > 1 ? (
        <span className={`${desk.seg} ${styles.composerTypes}`} role="group" aria-label="Tüüp">
          {types.map((t) => (
            <button key={t} type="button" aria-pressed={type === t} onPointerDown={keepFocus} onClick={() => setType(t)}>
              {typeLabels[t]}
            </button>
          ))}
        </span>
      ) : null}
      <button
        type="button"
        className={styles.composerLevel}
        aria-label={`Tase ${lv}. Vajuta, et muuta`}
        onPointerDown={keepFocus}
        onClick={() => setLevel((lv % 5) + 1)}
      >
        <small>tase</small>
        {lv}
      </button>
      <span className={styles.composerFields}>
        {fields.map((f, i) => (
          <textarea
            key={f}
            ref={i === 0 ? first : second}
            rows={1}
            value={texts[f] ?? ""}
            placeholder={placeholder(f)}
            aria-label={choice ? `Uus kaart, variant ${f === "optionA" ? "A" : "B"}` : "Uus kaart, eesti keeles"}
            maxLength={1000}
            enterKeyHint={f === "optionA" ? "next" : "send"}
            onChange={(e) => setTexts((x) => ({ ...x, [f]: e.target.value }))}
            onKeyDown={(e) => onKey(e, f)}
          />
        ))}
      </span>
      <button type="button" className={`sg-btn sg-btn--primary ${styles.composerAdd}`} onPointerDown={keepFocus} onClick={add} aria-disabled={!whole || undefined}>
        Lisa
      </button>
    </div>
  );
}
