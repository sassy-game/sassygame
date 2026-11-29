import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { Q } from "@/db/client";
import type * as schema from "@/db/schema";
import { kvEntries } from "@/db/schema";

// Short-lived counters in Postgres (kv_entries): rate limits and the day's mail count. Every row expires.

// (The cast: on the Db union, returning(fields) has no common overload.)
const pg = (db: Q) => db as unknown as PostgresJsDatabase<typeof schema>;

/**
 * Takes one of `limit` slots under `key` in ONE statement: true = taken, false = none left (nothing changed). The window starts at the
 * first slot and lasts `windowSec`; an expired row starts again at 1. Concurrent calls cannot take the same slot.
 */
export async function takeSlot(db: Q, key: string, limit: number, windowSec: number, now = new Date()): Promise<boolean> {
  const nowSql = sql`${now.toISOString()}::timestamptz`;
  const expiresAt = new Date(now.getTime() + windowSec * 1000);
  const rows = await pg(db)
    .insert(kvEntries)
    .values({ key, value: "1", expiresAt })
    .onConflictDoUpdate({
      target: kvEntries.key,
      set: {
        value: sql`case when ${kvEntries.expiresAt} <= ${nowSql} then '1' else (${kvEntries.value}::int + 1)::text end`,
        expiresAt: sql`case when ${kvEntries.expiresAt} <= ${nowSql} then ${expiresAt.toISOString()}::timestamptz else ${kvEntries.expiresAt} end`,
      },
      setWhere: sql`${kvEntries.expiresAt} <= ${nowSql} or ${kvEntries.value}::int < ${limit}`,
    })
    .returning({ one: sql<number>`1` });
  return rows.length > 0;
}

/** Gives back one slot taken with takeSlot (never below 0; an expired row is left alone). */
export async function releaseSlot(db: Q, key: string, now = new Date()): Promise<void> {
  await db
    .update(kvEntries)
    .set({ value: sql`(${kvEntries.value}::int - 1)::text` })
    .where(and(eq(kvEntries.key, key), gt(kvEntries.expiresAt, now), sql`${kvEntries.value}::int > 0`));
}

/** The live count under `key` (0 when none). */
export async function countOf(db: Q, key: string, now = new Date()): Promise<number> {
  const [row] = await db
    .select({ value: kvEntries.value })
    .from(kvEntries)
    .where(and(eq(kvEntries.key, key), gt(kvEntries.expiresAt, now)))
    .limit(1);
  return row ? Number(row.value) || 0 : 0;
}

/** Deletes expired rows (the daily cron); returns how many. */
export async function sweepKv(db: Q, now = new Date()): Promise<number> {
  const gone = await pg(db).delete(kvEntries).where(lte(kvEntries.expiresAt, now)).returning({ one: sql<number>`1` });
  return gone.length;
}
