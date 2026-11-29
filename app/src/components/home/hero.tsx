import Link from "next/link";
import { Pip } from "@/components/content/pip";
import type { Dict } from "@/i18n/dict";
import styles from "./hero.module.css";

type Texts = Dict["landing"]["hero"];
type Worlds = Dict["common"]["worlds"];

/**
 * The opening of the home page: a hand of three playing cards, one from each world, dealt into a fan once on load
 * (the page's only orchestrated motion; none with reduced motion). The copy and the one primary action sit beside it.
 */
export function Hero({ t, worlds, cta, browseHref }: { t: Texts; worlds: Worlds; cta: { href: string; label: string }; browseHref: string }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <div className={styles.copy}>
        <h1 id="hero-title" className={styles.title}>
          {t.title}
        </h1>
        <p className={styles.lead}>{t.lead}</p>
        <div className={styles.actions}>
          <Link className={`sg-btn sg-btn--primary ${styles.cta}`} href={cta.href}>
            {cta.label}
          </Link>
          <Link className={styles.browse} href={browseHref}>
            {t.browse}
          </Link>
        </div>
        <p className={styles.note}>{t.note}</p>
      </div>

      <figure className={styles.hand} aria-label={t.hand.label} role="img">
        <HandCard world="games" label={worlds.games.title} className={styles.left}>
          <span className={styles.choice}>{t.hand.optionA}</span>
          <span className={styles.or}>{t.hand.or}</span>
          <span className={styles.choice}>{t.hand.optionB}</span>
        </HandCard>
        <HandCard world="room" label={worlds.room.title} className={styles.right}>
          <span className={styles.roomTitle}>{t.hand.roomTitle}</span>
          <span className={styles.roomLine}>{t.hand.roomLine}</span>
          <span className={`sg-chip sg-chip--accent ${styles.timer}`}>
            <svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true">
              <circle cx="8" cy="9" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.4" />
              <path d="M8 6v3l2 1.5M6.5 1.8h3" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
            {t.hand.roomTimer}
          </span>
        </HandCard>
        <HandCard world="questions" label={worlds.questions.title} className={styles.center}>
          <span className={styles.question}>{t.hand.question}</span>
        </HandCard>
      </figure>
    </section>
  );
}

function HandCard({ world, label, className, children }: { world: "questions" | "games" | "room"; label: string; className: string; children: React.ReactNode }) {
  return (
    <span className={`sg-card ${styles.card} ${className}`} data-world={world} aria-hidden="true">
      <span className={styles.corner}>
        <Pip size={13} />
        <span>{label}</span>
      </span>
      <span className={styles.face}>{children}</span>
      <span className={`${styles.corner} ${styles.cornerEnd}`}>
        <Pip size={13} />
        <span>{label}</span>
      </span>
    </span>
  );
}
