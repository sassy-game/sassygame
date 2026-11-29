import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";
import { fontVars } from "./fonts";

export const metadata: Metadata = { title: "404 · SASSYGAME", robots: { index: false } };

/** For URLs no route matches (the localised pages have their own not-found). */
export default function GlobalNotFound() {
  return (
    <html lang="en" className={fontVars}>
      <body>
        <main className="sg-narrow" style={{ minHeight: "100dvh", display: "grid", placeContent: "center", textAlign: "center" }}>
          <h1>Not found</h1>
          <p className="sg-muted">Seda lehte ei leitud · Страница не найдена</p>
          <p>
            <Link className="sg-btn sg-btn--primary" href="/">
              SASSYGAME
            </Link>
          </p>
        </main>
      </body>
    </html>
  );
}
