import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Q } from "@/db/client";
import { packs } from "@/db/schema";
import { cardsOf, scenariosOf, type Card, type Pack, type Scenario } from "@/domain/packs";

// "Proovi läbi" (docs/design/admin-f.md, 7): before a pack goes live an admin plays it to its end exactly as a buyer
// would. The pack then remembers when, and a fingerprint of what players saw, so the admin can tell "tried" from
// "changed since it was tried". Only what a player sees counts: not its place in the store, status or price.

export type TryState = "never" | "changed" | "ok";

/** Object keys in a fixed order, so the same content always gives the same text. */
function stable(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(stable);
  if (v && typeof v === "object" && !(v instanceof Date)) {
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        .map(([k, x]) => [k, stable(x)]),
    );
  }
  return v;
}

/** What a player sees of one card or scenario: everything but the bookkeeping (ids, order fields, times). */
const BOOKKEEPING = new Set(["packId", "position", "createdAt", "updatedAt"]);
function seen(item: Card | Scenario): unknown {
  return Object.fromEntries(Object.entries(item).filter(([k]) => !BOOKKEEPING.has(k)));
}

/** A short fingerprint of a pack's playable content, in play order (cardsOf / scenariosOf). */
export function fingerprint(pack: Pick<Pack, "kind" | "title" | "tagline">, items: readonly (Card | Scenario)[]): string {
  const text = JSON.stringify(stable({ kind: pack.kind, title: pack.title, tagline: pack.tagline, items: items.map(seen) }));
  return createHash("sha256").update(text).digest("hex").slice(0, 20);
}

/** The fingerprint of a pack as it is in the database now. */
export async function packFingerprint(db: Q, pack: Pick<Pack, "id" | "kind" | "title" | "tagline">): Promise<string> {
  const items = pack.kind === "scenarios" ? await scenariosOf(db, pack.id) : await cardsOf(db, pack.id);
  return fingerprint(pack, items);
}

/** Whether the pack was played through, and whether it still holds what it held then. */
export const tryState = (pack: Pick<Pack, "triedAt" | "triedHash">, now: string): TryState =>
  !pack.triedAt ? "never" : pack.triedHash === now ? "ok" : "changed";

/** Remembers that the pack was played through, if it still holds what the admin played (`fp`). */
export async function markPackTried(db: Q, pack: Pick<Pack, "id" | "kind" | "title" | "tagline">, fp: string, now = new Date()): Promise<"ok" | "changed"> {
  if ((await packFingerprint(db, pack)) !== fp) return "changed";
  await db.update(packs).set({ triedAt: now, triedHash: fp }).where(eq(packs.id, pack.id));
  return "ok";
}
