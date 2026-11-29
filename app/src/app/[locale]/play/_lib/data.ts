import { and, eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { plays } from "@/db/schema";

/** Where a person stopped in a pack (the index of the next card or scenario), or null when they have not played it. */
export async function savedPosition(db: Q, userId: string, packId: string): Promise<number | null> {
  const [row] = await db
    .select({ position: plays.position })
    .from(plays)
    .where(and(eq(plays.userId, userId), eq(plays.packId, packId)))
    .limit(1);
  return row ? row.position : null;
}
