import Link from "next/link";
import { SiteIcon } from "@/components/site/icons";
import styles from "./hero.module.css";

/**
 * The opening of the home page (direction F): one big question-like line and one link under it, with a lot of air.
 * The link is the page's way in: the free starter pack when there is one, else the store.
 */
export function Hero({ title, lead, cta }: { title: string; lead: string; cta: { href: string; label: string } }) {
  return (
    <section className={styles.hero} aria-labelledby="hero-title">
      <h1 id="hero-title" className={styles.title}>
        {title}
      </h1>
      <p className={styles.lead}>{lead}</p>
      <Link className={styles.link} href={cta.href}>
        {cta.label}
        <SiteIcon name="arrow" />
      </Link>
    </section>
  );
}
