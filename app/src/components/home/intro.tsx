import Link from "next/link";
import { SiteIcon } from "@/components/site/icons";
import styles from "./intro.module.css";

/**
 * Under the home photo (18.12, the owner's note): a few plain words on what SASSYGAME is and what it gives, and a row
 * that opens the add-to-home-screen steps (the site is a web app: no app store). The row hides itself when the site
 * already runs from the home screen.
 */
export function Intro({
  text,
  note,
  install,
}: {
  text: string;
  note: string;
  install: { href: string; label: string; hint: string };
}) {
  return (
    <section className={`sg-glow ${styles.intro}`} aria-label="SASSYGAME">
      <div className={styles.words}>
        <p className={styles.text}>{text}</p>
        <p className={styles.note}>{note}</p>
      </div>
      <Link href={install.href} className={styles.install}>
        <span className={styles.icon} aria-hidden="true">
          <SiteIcon name="install" />
        </span>
        <span className={styles.label}>
          <b>{install.label}</b>
          <small>{install.hint}</small>
        </span>
        <SiteIcon name="right" size={18} className={styles.chev} />
      </Link>
    </section>
  );
}
