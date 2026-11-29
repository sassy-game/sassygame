import Link from "next/link";
import { WORLDS, type World } from "@/domain/game-kinds";
import type { Locale } from "@/i18n/config";
import type { Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import styles from "./worlds.module.css";

/** A line drawing per world, large and faint behind the card's text. */
const GLYPHS: Record<World, React.ReactNode> = {
  // A speech bubble with a question in it.
  questions: (
    <>
      <path d="M10 12h28a4 4 0 0 1 4 4v14a4 4 0 0 1-4 4H22l-8 7v-7h-4a4 4 0 0 1-4-4V16a4 4 0 0 1 4-4z" />
      <path d="M20.5 19.5a3.5 3.5 0 1 1 5 3.2c-1 .5-1.5 1.2-1.5 2.3v.5M24 29.2v.1" />
    </>
  ),
  // Two cards, one tipped over the other.
  games: (
    <>
      <rect x="9" y="11" width="18" height="26" rx="3" transform="rotate(-10 18 24)" />
      <rect x="21" y="11" width="18" height="26" rx="3" transform="rotate(10 30 24)" />
    </>
  ),
  // A timer.
  room: (
    <>
      <circle cx="24" cy="27" r="13" />
      <path d="M24 20v7l5 3M20 9h8M24 9v5M35 15l2.5-2.5" />
    </>
  ),
};

export function Worlds({ locale, title, worlds, more, cta }: { locale: Locale; title: string; worlds: Dict["common"]["worlds"]; more: Record<World, string>; cta: string }) {
  return (
    <section className={styles.section} aria-labelledby="worlds-title">
      <h2 id="worlds-title">{title}</h2>
      <ul className={styles.grid}>
        {WORLDS.map((w) => (
          <li key={w}>
            <Link href={routes.world(locale, w)} className={`sg-card ${styles.world}`} data-world={w}>
              <svg className={styles.glyph} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
                {GLYPHS[w]}
              </svg>
              <span className={styles.text}>
                <span className={styles.name}>{worlds[w].title}</span>
                <span className={styles.tagline}>{worlds[w].tagline}</span>
                <span className={styles.more}>{more[w]}</span>
                <span className={styles.cta}>
                  {cta}
                  <span aria-hidden="true"> →</span>
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
