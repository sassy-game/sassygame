import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

let n = 0;

export async function makeCreator(db: Db, over: Partial<typeof schema.creators.$inferInsert> = {}) {
  n += 1;
  const [row] = await db
    .insert(schema.creators)
    .values({ name: `Creator ${n}`, slug: `creator-${n}-${Math.random().toString(36).slice(2, 6)}`, ...over })
    .returning();
  return row;
}

/** A 10 % code by default. */
export async function makeCode(db: Db, over: Partial<typeof schema.discountCodes.$inferInsert> = {}) {
  n += 1;
  const [row] = await db
    .insert(schema.discountCodes)
    .values({ code: `CODE${n}${Math.random().toString(36).slice(2, 6).toUpperCase()}`, percentOff: 10, ...over })
    .returning();
  return row;
}
