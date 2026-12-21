import styles from "./steps.module.css";

export type Step = { title: string; text: string };

/**
 * Numbered steps, in order (Maria, 20.12: "Kuidas see käib" on the home page and the same on each world's page): the
 * number in the title face, red; a short title and a line under it.
 */
export function Steps({ items }: { items: Step[] }) {
  return (
    <ol className={styles.steps}>
      {items.map((s, i) => (
        <li key={i} className={styles.step}>
          <span className={styles.num} aria-hidden="true">
            {i + 1}
          </span>
          <div>
            <h3 className={styles.title}>{s.title}</h3>
            <p className={styles.text}>{s.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}
