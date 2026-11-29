import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Q } from "@/db/client";
import type * as schema from "@/db/schema";

/**
 * Q as one concrete type. Q is a union (postgres-js and PGlite databases and their transactions), and on a union
 * TypeScript loses some of drizzle's overloads, e.g. `.returning({ id })`. Both drivers behave the same at runtime
 * (src/server/auth.ts casts the same way).
 */
export const pg = (db: Q) => db as unknown as PostgresJsDatabase<typeof schema>;
