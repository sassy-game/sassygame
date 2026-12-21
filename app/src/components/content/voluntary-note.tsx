import styles from "./voluntary-note.module.css";

/**
 * "Every game is voluntary": a heart, a short title and a line (Maria, 20.12). "note": quiet, under the Game Room's
 * words; "box": the red-lit box, as the consent note on Home, at the end of a scenario.
 */
export function VoluntaryNote({ title, text, look = "note" }: { title: string; text: string; look?: "note" | "box" }) {
  return (
    <div className={styles.note} data-look={look}>
      <svg className={styles.icon} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
        <path d="M18 31s-11-6.5-11-15a6 6 0 0 1 11-3.3A6 6 0 0 1 29 16c0 8.5-11 15-11 15z" />
        <path d="M13.5 17.5l3 3 6-6" />
      </svg>
      <p className={styles.text}>
        <strong className={styles.title}>{title}</strong>
        {text}
      </p>
    </div>
  );
}
