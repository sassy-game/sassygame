// Applies the SQL migrations in ./drizzle. Runs before every Vercel build (package.json "vercel-build") and by hand
// with `npm run db:migrate`. Without DATABASE_URL on Vercel it warns and skips (first staging deploys before the database is in).
// Locally without DATABASE_URL it uses the local docker database (npm run db:up).

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { LOCAL_DATABASE_URL } from "../server/env";
import { errorSummary } from "../server/log";

async function main() {
  const url = process.env.DATABASE_URL?.trim() || (process.env.VERCEL ? "" : LOCAL_DATABASE_URL);
  if (!url) {
    // The first staging deploys run before the database is connected: build the site anyway, pages that need data show an error.
    console.warn("db:migrate: DATABASE_URL is not set in this Vercel environment; migrations skipped. Add it under Settings → Environment Variables.");
    return;
  }
  host = hostOf(url);
  if (process.env.VERCEL && host.endsWith(".railway.internal")) {
    throw new Setup(
      `DATABASE_URL points at Railway's private network (${host}), which Vercel cannot reach. ` +
        "Use the Postgres service's DATABASE_PUBLIC_URL (host …proxy.rlwy.net) with ?sslmode=require at the end.",
    );
  }
  const client = postgres(url, { max: 1, connect_timeout: 10, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log(`db:migrate: up to date (${host})`);
  } finally {
    await client.end();
  }
}

/** A setup mistake with a message that is safe to print (it never contains the connection string). */
class Setup extends Error {}

/** The host of a connection string, or "?" (the host is not secret; the user name and password are never printed). */
function hostOf(url: string): string {
  try {
    return new URL(url).hostname || "?";
  } catch {
    return "?";
  }
}

let host = "?";
main().catch((e: unknown) => {
  // Other errors' messages can contain the connection string: print only the class and codes, and the host.
  console.error(e instanceof Setup ? `db:migrate failed: ${e.message}` : `db:migrate failed: ${errorSummary(e)} at host ${host}`);
  process.exit(1);
});
