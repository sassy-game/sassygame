import { Steps } from "@/components/content/steps";
import type { Dict } from "@/i18n/dict";
import styles from "./how-it-works.module.css";

type Texts = Dict["landing"]["how"];

/** Three real steps, in order, written for the three worlds (Maria, 20.12). */
export function HowItWorks({ t }: { t: Texts }) {
  return (
    <section className={`sg-glow ${styles.section}`} aria-labelledby="how-title">
      <h2 id="how-title">{t.title}</h2>
      <Steps items={[t.pick, t.pass, t.pace]} />
    </section>
  );
}
