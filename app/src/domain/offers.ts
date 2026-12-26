import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Q } from "@/db/client";
import { users } from "@/db/schema";

// Stopping the offers from a letter, without signing in. The token in the link can do only this for one person.

const isToken = (v: unknown): v is string => z.uuid().safeParse(v).success;

/** Does the person behind this link get offers? Null: there is no such link. */
export async function offersOf(db: Q, token: unknown): Promise<{ on: boolean } | null> {
  if (!isToken(token)) return null;
  const [row] = await db.select({ at: users.offersConsentAt }).from(users).where(eq(users.mailToken, token)).limit(1);
  return row ? { on: row.at !== null } : null;
}

/** Stops the offers, or starts them again; the day they were first asked for stays when they are on already. */
export async function setOffers(db: Q, token: unknown, on: boolean, now = new Date()): Promise<void> {
  if (!isToken(token)) return;
  const current = await offersOf(db, token);
  if (!current || current.on === on) return;
  await db.update(users).set({ offersConsentAt: on ? now : null }).where(eq(users.mailToken, token));
}
