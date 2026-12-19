import type { Dict } from "@/i18n/dict";
import styles from "./how-it-works.module.css";

type Texts = Dict["landing"]["how"];

const ICONS = {
  // A small fan of cards.
  pick: (
    <>
      <rect x="6" y="9" width="13" height="19" rx="2.5" transform="rotate(-14 12.5 18.5)" />
      <rect x="17" y="8" width="13" height="19" rx="2.5" transform="rotate(12 23.5 17.5)" />
    </>
  ),
  // A phone passed from one hand to the other.
  pass: (
    <>
      <rect x="12" y="5" width="12" height="22" rx="2.5" />
      <path d="M16.5 23.5h3M4 18c2 4 4 6 8 7M32 14c-2-4-4-6-8-7" />
    </>
  ),
  // Play / pause: your own pace.
  pace: (
    <>
      <circle cx="18" cy="18" r="12" />
      <path d="M15 13v10M21 13v10" />
    </>
  ),
};

/** Three real steps, in order. */
export function HowItWorks({ t }: { t: Texts }) {
  const steps = (["pick", "pass", "pace"] as const).map((k) => ({ key: k, ...t[k] }));
  return (
    <section className={`sg-glow ${styles.section}`} aria-labelledby="how-title">
      <h2 id="how-title">{t.title}</h2>
      <ol className={styles.steps}>
        {steps.map((s) => (
          <li key={s.key} className={styles.step}>
            <svg className={styles.icon} viewBox="0 0 36 36" aria-hidden="true" focusable="false">
              {ICONS[s.key]}
            </svg>
            <div>
              <h3 className={styles.title}>{s.title}</h3>
              <p className={styles.text}>{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
