import Link from "next/link";
import { EmojiText } from "@/components/content/emoji-text";
import { VoluntaryNote } from "@/components/content/voluntary-note";
import { PlayBar } from "./play-bar";
import styles from "./play.module.css";
import scenario from "./scenario.module.css";
import type { GameTexts } from "./texts";

/**
 * The step after "Play" on a GAME ROOM pack (Maria, 30.12): the box from Home, "every game is voluntary", and a yes to go
 * on. The yes replaces this page in the browser's history, so Back from the scenarios leads to the pack, not here.
 */
export function ScenarioConsent({ title, nextHref, packHref, t }: { title: string; nextHref: string; packHref: string; t: GameTexts }) {
  const ts = t.scenarios;
  return (
    <div className={styles.screen}>
      <PlayBar exitHref={packHref} t={t} />
      <div className={scenario.ask}>
        <h1 className={styles.introTitle}>
          <EmojiText text={title} />
        </h1>
        <VoluntaryNote look="box" title={ts.voluntary.title} text={ts.voluntary.text} />
        <div className={styles.stack}>
          <Link href={nextHref} replace className="sg-btn sg-btn--white sg-btn--block">
            {ts.agree}
          </Link>
          <Link href={packHref} className="sg-btn sg-btn--glass sg-btn--block">
            {t.back}
          </Link>
        </div>
      </div>
    </div>
  );
}
