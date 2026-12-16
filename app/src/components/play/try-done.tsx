"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SiteIcon } from "@/components/site/icons";
import styles from "./try.module.css";

// The end of a try ("Proovi läbi", docs/design/admin-f.md 7). A card pack is one part: reaching its last card marks the
// pack tried. A GAME ROOM pack has one part per scenario: each finished one is kept on this device (for this version of
// the pack), the note names the ones still left, and the last one marks the pack tried. Admin words: Estonian.

export type TryPart = { key: string; title: string; href: string };
type Mark = () => Promise<"ok" | "changed" | "no">;
type State = { at: "saving" } | { at: "left"; left: TryPart[]; total: number } | { at: "ok" } | { at: "changed" } | { at: "failed" };

const storeKey = (fp: string) => `sg-try:${fp}`;

function doneParts(fp: string): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(storeKey(fp)) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function TryDone({ fp, part, parts, mark, editHref }: { fp: string; part: string; parts: TryPart[]; mark: Mark; editHref: string }) {
  const [state, setState] = useState<State>({ at: "saving" });

  useEffect(() => {
    let live = true;
    const done = doneParts(fp);
    done.add(part);
    try {
      localStorage.setItem(storeKey(fp), JSON.stringify([...done]));
    } catch {
      // private mode: this one part still counts below
    }
    const left = parts.filter((p) => !done.has(p.key));
    if (left.length) {
      queueMicrotask(() => live && setState({ at: "left", left, total: parts.length }));
      return () => {
        live = false;
      };
    }
    mark()
      .then((r) => live && setState({ at: r === "ok" ? "ok" : r === "changed" ? "changed" : "failed" }))
      .catch(() => live && setState({ at: "failed" }));
    return () => {
      live = false;
    };
  }, [fp, part, parts, mark]);

  let head: React.ReactNode;
  let text: React.ReactNode;
  let tone: "ok" | "warn" | undefined;
  if (state.at === "saving") {
    head = "Panen proovi kirja…";
  } else if (state.at === "ok") {
    tone = "ok";
    head = (
      <>
        <SiteIcon name="check" size={18} /> Proovitud
      </>
    );
    text = "Mängisid paki lõpuni läbi. Kui kõik oli korras, vajuta „Tagasi muutma“ ja seal „Avalda“.";
  } else if (state.at === "left") {
    head = `Proovitud ${state.total - state.left.length} / ${state.total}`;
    text = "Mängi läbi ka need stsenaariumid, siis on pakk proovitud:";
  } else if (state.at === "changed") {
    tone = "warn";
    head = "Pakki muudeti proovi ajal";
    text = "Mängi see uuesti läbi, et proov läheks kirja.";
  } else {
    tone = "warn";
    head = "Proovi ei õnnestunud kirja panna";
    text = "Kontrolli ühendust ja mängi viimane kaart uuesti.";
  }

  return (
    <div className={styles.done} role="status" lang="et">
      <p className={styles.doneHead} data-tone={tone}>
        {head}
      </p>
      {text ? <p className={styles.doneText}>{text}</p> : null}
      {state.at === "left" ? (
        <ul className={styles.left}>
          {state.left.map((p) => (
            <li key={p.key}>
              <Link href={p.href}>{p.title}</Link>
            </li>
          ))}
        </ul>
      ) : null}
      <a href={editHref} className="sg-btn sg-btn--glass sg-btn--sm sg-btn--block">
        Tagasi muutma
      </a>
    </div>
  );
}
