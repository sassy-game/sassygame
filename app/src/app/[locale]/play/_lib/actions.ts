"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { getPackBySlug, getPlayablePack, savePlay } from "@/domain/packs";
import { markPackTried } from "@/domain/play/tried";
import { logFailure } from "@/server/log";
import { currentUser } from "@/server/session";

const Input = z.object({
  slug: z.string().min(1).max(200),
  position: z.number().int().min(0).max(10_000),
});

/**
 * Remembers where a signed-in player is in a pack (the index of the next card or scenario). Anonymous visitors and
 * anything malformed are ignored: losing a position is never worth an error on the player's screen.
 */
export async function savePosition(slug: string, position: number): Promise<void> {
  const input = Input.safeParse({ slug, position });
  if (!input.success) return;
  const user = await currentUser();
  if (!user) return;
  try {
    const db = getDb();
    const pack = await getPlayablePack(db, input.data.slug, user);
    if (!pack) return;
    await savePlay(db, user.id, pack.id, input.data.position);
  } catch (e) {
    logFailure("[play] saving the position failed", e);
  }
}

/**
 * "Proovi läbi": an admin reached the end of a pack that is not live yet. Remembered only while the pack still holds what
 * was played (`fp`); "changed" when it was edited meanwhile, "no" for anyone else.
 */
export async function markTried(slug: string, fp: string): Promise<"ok" | "changed" | "no"> {
  if (typeof slug !== "string" || typeof fp !== "string" || fp.length > 64) return "no";
  const user = await currentUser();
  if (!user?.isAdmin) return "no";
  try {
    const db = getDb();
    const pack = await getPackBySlug(db, slug, { includeHidden: true });
    if (!pack) return "no";
    return await markPackTried(db, pack, fp);
  } catch (e) {
    logFailure("[play] marking the pack tried failed", e);
    return "no";
  }
}
