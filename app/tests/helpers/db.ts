import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import type { Db } from "@/db/client";
import * as schema from "@/db/schema";
import type { I18n } from "@/i18n/field";

/** A fresh in-memory Postgres (PGlite) with every migration applied. One per test file (beforeAll) is enough. */
export async function makeTestDb(): Promise<Db> {
  const db = drizzle(new PGlite(), { schema });
  await migrate(db, { migrationsFolder: "./drizzle" });
  return db;
}

export const tx = (et: string, en = et, ru = et): I18n => ({ et, en, ru });

let n = 0;
/** Inserts a published pack (defaults: a free questions pack) and returns it. */
export async function makePack(db: Db, over: Partial<typeof schema.packs.$inferInsert> = {}) {
  n += 1;
  const [row] = await db
    .insert(schema.packs)
    .values({ slug: `pack-${n}-${Math.random().toString(36).slice(2, 7)}`, world: "questions", kind: "questions", title: tx(`Pack ${n}`), status: "published", ...over })
    .returning();
  return row;
}

export async function makeUser(db: Db, email = `user${++n}@example.com`) {
  const [row] = await db.insert(schema.users).values({ email }).returning();
  return row;
}
