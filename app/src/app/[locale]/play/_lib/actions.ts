"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPackBySlug, getPlayablePack, savePlay } from "@/domain/packs";
import { isPlayable } from "@/domain/play/preview";
import { markPackTried } from "@/domain/play/tried";
import { rate } from "@/domain/ratings";
import { logFailure } from "@/server/log";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import { loadPlay, loadScenarios } from "./load";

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

const RateInput = z.object({
  slug: z.string().min(1).max(200),
  scenario: z.string().min(1).max(200).nullable(),
  stars: z.number().int().min(1).max(5),
  device: z.uuid().nullable(),
});

/**
 * A player's stars at the end of a game: a deck (`scenario` null) or one scenario of a Game Room. Only a game the
 * player could play to its end counts (a preview's locked cards cannot be rated). A signed-in player is counted by the
 * account, anyone else by the random id their phone keeps (`device`). That id comes from the phone, so anonymous stars
 * are also limited per address (LIMITS.rateIp). Nothing is said back on failure: the thanks stays on the player's
 * screen either way.
 */
export async function rateGame(slug: string, scenario: string | null, stars: number, device: string | null): Promise<"ok" | "no"> {
  const input = RateInput.safeParse({ slug, scenario, stars, device });
  if (!input.success) return "no";
  try {
    const data = await loadPlay(input.data.slug);
    if (!data) return "no";
    const { pack, access, user } = data;
    // an admin trying a pack that is not live yet is not a player
    if (user?.isAdmin && pack.status !== "published") return "no";
    const rater = user ? { userId: user.id } : input.data.device ? { device: input.data.device } : null;
    if (!rater) return "no";
    let scenarioId: string | null = null;
    if (pack.kind === "scenarios") {
      const all = await loadScenarios(pack.id);
      const at = all.findIndex((s) => s.slug === input.data.scenario);
      if (!isPlayable(at, access)) return "no";
      scenarioId = all[at].id;
    } else if (input.data.scenario !== null || !access.full) {
      return "no";
    }
    const db = getDb();
    if (!user && !(await allow(db, "rateIp", clientIp(await headers())))) return "no";
    await rate(db, { packId: pack.id, scenarioId }, rater, input.data.stars);
    return "ok";
  } catch (e) {
    logFailure("[play] saving the stars failed", e);
    return "no";
  }
}
