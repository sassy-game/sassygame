"use server";

import { z } from "zod";
import { getDb } from "@/db/client";
import { getPackBySlug, savePlay } from "@/domain/packs";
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
    const pack = await getPackBySlug(db, input.data.slug, { includeHidden: user.isAdmin });
    if (!pack) return;
    await savePlay(db, user.id, pack.id, input.data.position);
  } catch (e) {
    logFailure("[play] saving the position failed", e);
  }
}
