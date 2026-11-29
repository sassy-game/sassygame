import Link from "next/link";
import type { Locale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";

export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  const t = getDict(locale).common;
  return (
    <div className="sg-page">
      <h1>SASSYGAME</h1>
      <div style={{ display: "grid", gap: "1rem", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", marginTop: "2rem" }}>
        {(["questions", "games", "room"] as const).map((w) => (
          <Link key={w} href={routes.world(locale, w)} data-world={w} className="sg-card" style={{ padding: "1.5rem", textDecoration: "none", display: "grid", alignContent: "end" }}>
            <h2 style={{ color: "var(--accent)" }}>{t.worlds[w].title}</h2>
            <p className="sg-muted">{t.worlds[w].tagline}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
