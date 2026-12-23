"use client";

import Link from "next/link";
import { useRef } from "react";
import { EmojiText } from "@/components/content/emoji-text";
import { Photo } from "@/components/photo/photo";
import type { PhotoSource } from "@/components/photo/photos";
import { SiteIcon } from "@/components/site/icons";
import styles from "./who-for.module.css";

export type WhoForItem = { key: string; name: string; text: string; photo: PhotoSource; start: { href: string; label: string } | null };

/**
 * "Kellele mäng sobib?" (canvas page b7, Maria's pick B, 23.12): big names, one open at a time (<details name>: the
 * browser closes the other one, and it works before any script has loaded). On a phone the photo opens under the name; from
 * 900px the photo of the open one stands at the right, and stays when all are closed.
 */
export function WhoFor({ title, items }: { title: string; items: WhoForItem[] }) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // the one above closes at the same time and everything moves up: bring the opened name back if it left the screen
  function opened(e: React.ToggleEvent<HTMLDetailsElement>) {
    const el = e.currentTarget;
    if (!el.open) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (el.getBoundingClientRect().top < 0) el.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }, 340);
  }

  return (
    <section className={`sg-glow ${styles.section}`} aria-labelledby="who-title">
      <h2 id="who-title" className={styles.title}>
        {title}
      </h2>
      <div className={styles.wide}>
        <div className={styles.names}>
          {items.map((w, i) => (
            <details key={w.key} name="who-for" className={styles.item} open={i === 0} onToggle={opened}>
              <summary>
                <h3 className="sg-title">{w.name}</h3>
                <span className={styles.mark} aria-hidden="true" />
              </summary>
              <div className={styles.inside}>
                <span className={styles.photo}>
                  <Photo photo={w.photo} className={styles.cover} sizes="(min-width: 900px) 1px, 94vw" />
                </span>
                <p>
                  <EmojiText text={w.text} />
                </p>
                {w.start ? (
                  <Link href={w.start.href} className={styles.start}>
                    <span>
                      <EmojiText text={w.start.label} />
                    </span>
                    <SiteIcon name="arrow" size={18} />
                  </Link>
                ) : null}
              </div>
            </details>
          ))}
        </div>
        <div className={styles.stage} aria-hidden="true">
          {items.map((w) => (
            <Photo key={w.key} photo={w.photo} className={styles.cover} sizes="(min-width: 900px) 40vw, 1px" />
          ))}
        </div>
      </div>
    </section>
  );
}
