import { Mark } from "@/components/brand/logo";
import { safeNext } from "@/lib/safe-next";

/** The staging gate (SITE_GATE): a passphrase before anything else. */
export default async function GatePage({ searchParams }: { searchParams: Promise<{ n?: string; e?: string }> }) {
  const q = await searchParams;
  const next = safeNext(q.n, "/");
  return (
    <main className="sg-narrow" style={{ minHeight: "100dvh", display: "grid", placeContent: "center", gap: "0.5rem", textAlign: "center" }}>
      <div style={{ display: "grid", justifyItems: "center" }}>
        <Mark size={64} />
      </div>
      <h1 style={{ marginTop: "1rem" }}>Coming soon</h1>
      <p className="sg-muted">Varsti · Скоро</p>
      <form method="post" action="/api/gate" style={{ marginTop: "1rem", textAlign: "left" }}>
        <input type="hidden" name="n" value={next} />
        <div className="sg-field">
          <label htmlFor="passphrase">Preview passphrase</label>
          <input id="passphrase" name="passphrase" type="password" className="sg-input" autoComplete="current-password" required autoFocus />
        </div>
        {q.e && <p className="sg-error">That passphrase did not match.</p>}
        <button className="sg-btn sg-btn--primary sg-btn--block">Open preview</button>
      </form>
    </main>
  );
}
