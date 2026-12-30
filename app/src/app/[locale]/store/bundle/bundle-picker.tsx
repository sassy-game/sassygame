"use client";

import Form from "next/form";
import Link from "next/link";
import { useRef, useState } from "react";
import { EmojiText } from "@/components/content/emoji-text";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import { UnderBar } from "@/components/site/under-bar";
import { BundleFan, BundleMinis, Embers } from "@/components/store/bundle";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { formatPrice } from "@/lib/money";
import styles from "./bundle.module.css";

export type PickerOption = {
  slug: string;
  title: string;
  priceCents: number;
  price: string;
  level: number;
  levelWord: string;
  owned: boolean;
  photo: PhotoSource;
};
export type PickerWorld = { world: "questions" | "games" | "room"; name: string; options: PickerOption[] };

const fill = (s: string, v: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? ""));

/**
 * The choice itself: your hand of three on top, one row per world (tap a pack to pick it; the picks are radio buttons,
 * one per world), and a bar on the bottom edge with your three, the price and "Edasi maksma". From 900px the hand, the
 * price and the button stay on the left. The form sends the three picks to the bundle's checkout (?questions=…&games=…),
 * or, with "Kingi", to the form that gives them to someone. `present`: the whole choice is for someone else.
 */
export function BundlePicker({
  locale,
  title,
  lead,
  bundlePriceCents,
  worlds,
  initial,
  action,
  present,
  giveAction,
  giveHref,
  backHref,
  backLabel,
  t,
}: {
  locale: Locale;
  title: string;
  lead: string;
  bundlePriceCents: number;
  worlds: PickerWorld[];
  initial: Record<string, string>;
  action: string;
  present: boolean;
  /** The present's form. */
  giveAction: string;
  /** The same choice for a present, always offered on top (Maria could not find it, 29.12); null when it is one already. */
  giveHref: string | null;
  backHref: string;
  backLabel: string;
  t: Dict["store"]["bundle"];
}) {
  const [picks, setPicks] = useState<Record<string, string>>(initial);
  // the place in the bar's hand a photo last flew to (n: a new landing each time, so its little pop plays again)
  const [land, setLand] = useState<{ i: number; n: number } | null>(null);
  const slots = useRef<HTMLSpanElement>(null);

  const picked = worlds.map((w) => w.options.find((o) => o.slug === picks[w.world] && !o.owned) ?? null);
  const done = picked.filter(Boolean).length;
  const complete = done === worlds.length;
  const separate = picked.reduce((s, p) => s + (p?.priceCents ?? 0), 0);
  const total = Math.min(bundlePriceCents, separate);
  const missing = worlds.find((_, i) => !picked[i]);

  function choose(world: PickerWorld, option: PickerOption, from: HTMLElement) {
    if (option.owned || picks[world.world] === option.slug) return;
    setPicks((p) => ({ ...p, [world.world]: option.slug }));
    fly(from, worlds.indexOf(world));
  }

  // the picked photo flies into its place in the bottom bar's hand (not when the person asks for less motion)
  function fly(from: HTMLElement, index: number) {
    const img = from.querySelector("img");
    const slot = slots.current?.querySelector("[aria-hidden]")?.children[index] as HTMLElement | undefined;
    if (!img || !slot || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const a = img.getBoundingClientRect();
    const b = slot.getBoundingClientRect();
    if (!b.width || b.bottom < 0 || b.top > innerHeight) return;
    const ghost = img.cloneNode() as HTMLImageElement;
    Object.assign(ghost.style, {
      position: "fixed", left: `${a.left}px`, top: `${a.top}px`, width: `${a.width}px`, height: `${a.height}px`, margin: "0",
      objectFit: "cover", borderRadius: "18px", zIndex: "40", pointerEvents: "none", transformOrigin: "0 0",
      boxShadow: "0 20px 40px rgb(0 0 0 / 60%)",
    });
    document.body.append(ghost);
    const move = `translate(${b.left - a.left}px, ${b.top - a.top}px) scale(${b.width / a.width}, ${b.height / a.height})`;
    const run = ghost.animate([{ transform: "none" }, { transform: move, borderRadius: "40px" }], { duration: 480, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" });
    setLand((l) => ({ i: index, n: (l?.n ?? 0) + 1 }));
    run.onfinish = run.oncancel = () => ghost.remove();
  }

  const [before, after] = t.separately.split("{price}");
  const priceLine = complete ? (
    <span className={styles.txt}>
      <span className={styles.big}>{formatPrice(total, locale)}</span>
      {separate > total ? (
        <span>
          {before}
          <s>{formatPrice(separate, locale)}</s>
          {after}
        </span>
      ) : null}
    </span>
  ) : (
    <span className={styles.txt}>
      <b>{fill(t.count, { n: done })}</b>
      <span>{missing ? t.missing[missing.world] : ""}</span>
    </span>
  );

  return (
    <Form action={action} className={styles.page}>
      <aside className={styles.side}>
        <span className={styles.embers} aria-hidden="true">
          <Embers />
        </span>
        <Link href={backHref} className={styles.back}>
          <SiteIcon name="back" size={18} />
          {backLabel}
        </Link>
        <div className={styles.hand}>
          <UnderBar phone />
          <BundleFan
            size="md"
            cards={worlds.map((w, i) => ({ world: w.name, photo: picked[i]?.photo }))}
          />
        </div>
        <h1 className={`sg-title ${styles.title}`}>{title}</h1>
        <p className={styles.lead}>{complete ? `${t.three} ${t.change}` : lead}</p>
        <ul className={styles.three} aria-label={t.yourThree}>
          {worlds.map((w, i) => (
            <li key={w.world}>
              {picked[i] ? (
                <span className={styles.chosen}>
                  <EmojiText text={picked[i].title} />
                </span>
              ) : (
                <a href={`#maailm-${w.world}`} className={styles.toChoose}>
                  {w.name}
                </a>
              )}
            </li>
          ))}
        </ul>

        <div className={styles.bar} data-complete={complete ? "" : undefined}>
          <div className={styles.barRow}>
            <span ref={slots} className={styles.slots}>
              <span key={land?.n ?? 0} className={styles.minisWrap} data-landed={land?.i}>
                <BundleMinis photos={picked.map((p) => p?.photo ?? null)} />
              </span>
            </span>
            <span aria-live="polite" className={styles.barText}>
              {priceLine}
            </span>
          </div>
          {complete ? (
            <div className={styles.barButtons}>
              <button type="submit" className="sg-btn sg-btn--primary">
                {present ? t.giveNext : t.pay}
              </button>
              {present ? null : (
                <button type="submit" formAction={giveAction} className="sg-btn sg-btn--ghost">
                  <SiteIcon name="gift" size={20} />
                  {t.give}
                </button>
              )}
            </div>
          ) : (
            <a href={`#maailm-${missing?.world ?? ""}`} className="sg-btn sg-btn--quiet sg-btn--block">
              {t.pickAll}
            </a>
          )}
        </div>
      </aside>

      <div className={styles.worlds}>
        {giveHref ? (
          <p className={styles.giveHint}>
            <span>{worlds.some((w) => w.options.some((o) => o.owned)) ? t.giveHint : t.giveAsk}</span>
            <Link href={giveHref}>
              <SiteIcon name="gift" size={20} />
              {t.givePick}
            </Link>
          </p>
        ) : null}
        {worlds.map((w, i) => {
          const open = w.options.filter((o) => !o.owned);
          const hint = open.length === 1 ? t.onlyOne : open.length < w.options.length ? `${t.pickHint} ${t.ownedHint}` : t.pickHint;
          return (
            <section key={w.world} id={`maailm-${w.world}`} className={styles.world} role="radiogroup" aria-labelledby={`maailm-${w.world}-nimi`}>
              <h2 className={styles.worldHead}>
                <span className={styles.num} aria-hidden="true">
                  {i + 1}
                </span>
                <span id={`maailm-${w.world}-nimi`} className={styles.worldName}>
                  {w.name}
                </span>
                <span className={styles.state} data-ok={picked[i] ? "" : undefined}>
                  {picked[i] ? (
                    <>
                      <SiteIcon name="check" size={16} />
                      {t.picked}
                    </>
                  ) : (
                    t.pickOne
                  )}
                </span>
              </h2>
              <p className={styles.hint}>{hint}</p>
              <div className={styles.row}>
                {w.options.map((o) => (
                  <label key={o.slug} className={styles.tile} data-owned={o.owned ? "" : undefined}>
                    <input
                      type="radio"
                      name={w.world}
                      value={o.slug}
                      className="sg-visually-hidden"
                      checked={picks[w.world] === o.slug && !o.owned}
                      disabled={o.owned}
                      onChange={(e) => choose(w, o, e.currentTarget.parentElement!)}
                    />
                    <span className={styles.photo}>
                      <Photo photo={o.photo} className={styles.cover} sizes="190px" />
                      <span className={styles.tick} aria-hidden="true">
                        <SiteIcon name="check" size={18} />
                      </span>
                      <span className={styles.price}>{o.owned ? t.owned : o.price}</span>
                      <span className={`sg-title ${styles.tileTitle}`}>{o.title}</span>
                    </span>
                    <span className={styles.level}>
                      <span className={styles.pips} aria-hidden="true">
                        {[1, 2, 3, 4, 5].map((n) => (
                          <i key={n} data-on={n <= o.level ? "" : undefined} />
                        ))}
                      </span>
                      {o.levelWord}
                    </span>
                  </label>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </Form>
  );
}

