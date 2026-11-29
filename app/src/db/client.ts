import { drizzle } from "drizzle-orm/postgres-js";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { PgliteDatabase } from "drizzle-orm/pglite";
import postgres from "postgres";
import { serverEnv } from "@/server/env";
import * as schema from "./schema";

/** Query functions take a Db as their first parameter: the server passes getDb(), tests pass PGlite. */
export type Db = PostgresJsDatabase<typeof schema> | PgliteDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** The database or an open transaction. */
export type Q = Db | Tx;

// max 5 per instance, fail fast on an unreachable database, drop idle sockets after 20 s (same settings as MS Lab).
const POOL = { max: 5, connect_timeout: 5, idle_timeout: 20, fetch_types: false } as const;

// On globalThis: `next dev` re-evaluates modules on hot reload, and a pool per reload would exhaust Postgres.
const shared = globalThis as typeof globalThis & { __sassygameDb?: Db };

export function getDb(): Db {
  return (shared.__sassygameDb ??= drizzle(postgres(serverEnv().DATABASE_URL, POOL), { schema }));
}
