// Applies the SQL migrations in ./drizzle. Runs before every Vercel build (package.json "vercel-build") and by hand
// with `npm run db:migrate`. Without DATABASE_URL on Vercel it warns and skips (first staging deploys before the database is in).
// Locally without DATABASE_URL it uses the local docker database (npm run db:up).

import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import postgres from "postgres";
import { LOCAL_DATABASE_URL } from "../server/env";

async function main() {
  const url = process.env.DATABASE_URL?.trim() || (process.env.VERCEL ? "" : LOCAL_DATABASE_URL);
  if (!url) {
    // The first staging deploys run before the database is connected: build the site anyway, pages that need data show an error.
    console.warn("db:migrate: DATABASE_URL is not set in this Vercel environment; migrations skipped. Add it under Settings → Environment Variables.");
    return;
  }
  const client = postgres(url, { max: 1, connect_timeout: 10, onnotice: () => {} });
  try {
    await migrate(drizzle(client), { migrationsFolder: "./drizzle" });
    console.log("db:migrate: up to date");
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => {
  // The message can contain the connection string: print only the class and code.
  const err = e as { name?: string; code?: string };
  console.error(`db:migrate failed: ${err?.name ?? "Error"}${err?.code ? ` (code ${err.code})` : ""}`);
  process.exit(1);
});
