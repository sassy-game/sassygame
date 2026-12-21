"use server";

import { headers } from "next/headers";
import { after } from "next/server";
import { z } from "zod";
import { getDb } from "@/db/client";
import { getPackBySlug, getPlayablePack, savePlay } from "@/domain/packs";
import { isPlayable } from "@/domain/play/preview";
import { markPackTried } from "@/domain/play/tried";
import { cleanComment, comment, COMMENT_MAX, rate } from "@/domain/ratings";
import { pick } from "@/i18n/field";
import { logFailure } from "@/server/log";
import { playerCommentMessage } from "@/server/player-comment";
import { allow, clientIp } from "@/server/ratelimit";
import { currentUser } from "@/server/session";
import { sendTelegram } from "@/server/telegram";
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

const GameInput = z.object({
  slug: z.string().min(1).max(200),
  scenario: z.string().min(1).max(200).nullable(),
  device: z.uuid().nullable(),
});

/**
 * The game a player rates or writes about, and who they are: only a game the player could play to its end counts (a
 * preview's locked cards cannot be rated). A signed-in player is counted by the account, anyone else by the random id
 * their phone keeps (`device`). Null when it is not a game this player can rate.
 */
async function ratedGame(input: z.infer<typeof GameInput>) {
  const data = await loadPlay(input.slug);
  if (!data) return null;
  const { pack, access, user } = data;
  // an admin trying a pack that is not live yet is not a player
  if (user?.isAdmin && pack.status !== "published") return null;
  const rater = user ? { userId: user.id } : input.device ? { device: input.device } : null;
  if (!rater) return null;
  let scenarioId: string | null = null;
  let scenarioTitle: string | null = null;
  if (pack.kind === "scenarios") {
    const all = await loadScenarios(pack.id);
    const at = all.findIndex((s) => s.slug === input.scenario);
    if (!isPlayable(at, access)) return null;
    scenarioId = all[at].id;
    scenarioTitle = pick(all[at].title, "et");
  } else if (input.scenario !== null || !access.full) {
    return null;
  }
  return { game: { packId: pack.id, scenarioId }, rater, signedIn: !!user, about: { pack: pick(pack.title, "et"), scenario: scenarioTitle } };
}

/**
 * A player's stars at the end of a game: a deck (`scenario` null) or one scenario of a Game Room (see ratedGame). The
 * phone's id comes from the phone, so anonymous stars are also limited per address (LIMITS.rateIp). Nothing is said
 * back on failure: the thanks stays on the player's screen either way.
 */
export async function rateGame(slug: string, scenario: string | null, stars: number, device: string | null): Promise<"ok" | "no"> {
  const input = GameInput.extend({ stars: z.number().int().min(1).max(5) }).safeParse({ slug, scenario, stars, device });
  if (!input.success) return "no";
  try {
    const found = await ratedGame(input.data);
    if (!found) return "no";
    const db = getDb();
    if (!found.signedIn && !(await allow(db, "rateIp", clientIp(await headers())))) return "no";
    await rate(db, found.game, found.rater, input.data.stars);
    return "ok";
  } catch (e) {
    logFailure("[play] saving the stars failed", e);
    return "no";
  }
}

/**
 * The few words a player adds after their stars (an empty text takes them away). Kept with the stars, so it needs
 * them first. Limited per address for everyone (LIMITS.commentIp): each save is a write, whoever sends it. Words
 * written also go to the team's Telegram (Dim, 20.12), after the answer, so the player never waits for it.
 */
export async function commentGame(slug: string, scenario: string | null, text: string, device: string | null): Promise<"ok" | "no"> {
  const input = GameInput.extend({ text: z.string().max(COMMENT_MAX * 2) }).safeParse({ slug, scenario, text, device });
  if (!input.success) return "no";
  const words = cleanComment(input.data.text);
  if (words && words.length > COMMENT_MAX) return "no";
  try {
    const found = await ratedGame(input.data);
    if (!found) return "no";
    const db = getDb();
    if (!(await allow(db, "commentIp", clientIp(await headers())))) return "no";
    const stars = await comment(db, found.game, found.rater, words);
    if (stars === null) return "no";
    if (words) {
      const text = playerCommentMessage({ ...found.about, stars, text: words, withAccount: found.signedIn });
      after(() => sendTelegram(text, "player-comment"));
    }
    return "ok";
  } catch (e) {
    logFailure("[play] saving a comment failed", e);
    return "no";
  }
}
