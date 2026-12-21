"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { bulkCards, bulkSchema, packKindOf } from "@/domain/admin/cards";
import { formObject } from "@/domain/admin/form";
import { createDraftPack, deletePack, movePack, movePackOnto, PACK_PARTS, packFilterSchema, setPackFeatured, updatePackPart } from "@/domain/admin/packs";
import { packChecks, setPackStatus, type ContentStatus, type PublishChecks } from "@/domain/admin/publish";
import { OFFERED_KINDS } from "@/domain/game-kinds";
import { createDraftScenario, deleteScenario, moveScenario, SCENARIO_PARTS, updateScenarioPart } from "@/domain/admin/scenarios";
import { z } from "zod";
import { adminAction, idOf, invalid, quietAction, toResult, type QuietResult } from "../_lib/action";

// Packs, their cards and their scenarios. Every action checks the admin (adminAction) and validates its input.

const dirOf = (v: unknown): "up" | "down" => (v === "up" ? "up" : "down");

/** "+ Uus pakk": an empty draft of the chosen kind, and its editor opens. */
export async function createDraftPackAction(kind: string): Promise<ActionResult> {
  return adminAction("create draft pack", async (db) => {
    const { id } = await createDraftPack(db, z.enum(OFFERED_KINDS).parse(kind));
    return { ok: true, redirectTo: `/admin/packs/${id}` };
  });
}

/** One part of the pack editor (texts, settings, address): each is its own autosave form. */
export async function savePackPartAction(packId: string, part: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save pack part", async (db) => toResult(await updatePackPart(db, idOf(packId), z.enum(PACK_PARTS).parse(part), formObject(fd))), fd);
}

/** What the publish dialog lists. */
export async function packChecksAction(packId: string): Promise<QuietResult<PublishChecks>> {
  return quietAction("pack checks", async (db) => {
    const c = await packChecks(db, idOf(packId));
    return c ? { ok: true, value: c } : { ok: false, errors: { _: "Pakki ei leitud." } };
  });
}

/** "Avalda", "Peida poest" (archive or draft), "Avalda uuesti". */
export async function setPackStatusAction(packId: string, status: ContentStatus): Promise<ActionResult> {
  return adminAction("set pack status", async (db) => toResult(await setPackStatus(db, idOf(packId), z.enum(["draft", "published", "archived"]).parse(status))));
}

export async function movePackAction(packId: string, dir: string, filter: Record<string, string | undefined>): Promise<ActionResult> {
  return adminAction("move pack", async (db) => {
    await movePack(db, idOf(packId), dirOf(dir), packFilterSchema.parse(filter));
    return { ok: true };
  });
}

/** Drag and drop (or Alt+↑/↓) in the packs list: the pack takes the place of `targetId`. */
export async function movePackOntoAction(packId: string, targetId: string): Promise<ActionResult> {
  return adminAction("move pack onto", async (db) => {
    await movePackOnto(db, idOf(packId), idOf(targetId));
    return { ok: true };
  });
}

/** "Esile" switch in the packs list. */
export async function setPackFeaturedAction(packId: string, on: boolean): Promise<ActionResult> {
  return adminAction("feature pack", async (db) => ((await setPackFeatured(db, idOf(packId), on === true)) ? { ok: true } : invalid({ _: "Pakki ei leitud." })));
}

/** From the editor it goes back to the list (`back`); from the list's row menu the list just loses the row. */
export async function deletePackAction(packId: string, back = true): Promise<ActionResult> {
  return adminAction("delete pack", async (db) => {
    const r = await deletePack(db, idOf(packId));
    if (!r.ok) return invalid(r.errors);
    return back === false ? { ok: true, message: "Pakk kustutatud." } : { ok: true, redirectTo: "/admin/packs" };
  });
}

// ---------------------------------------------------------------- cards

// The cards themselves are edited one row at a time in the card table (./card-table.ts).

export async function bulkCardsAction(packId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("bulk cards", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    return toResult(await bulkCards(db, pack, bulkSchema.parse(formObject(fd))));
  });
}

// ---------------------------------------------------------------- scenarios

/** "+ Lisa stsenaarium": an empty scenario at the end, and its editor opens. */
export async function createDraftScenarioAction(packId: string): Promise<ActionResult> {
  return adminAction("create draft scenario", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    if (pack.kind !== "scenarios") return invalid({ _: "Stsenaariumid käivad ainult Mängutoa pakki." });
    const { id } = await createDraftScenario(db, pack.id);
    return { ok: true, redirectTo: `/admin/packs/${pack.id}/scenarios/${id}` };
  });
}

/** One part of the scenario editor (texts, settings, address): each is its own autosave form. */
export async function saveScenarioPartAction(packId: string, scenarioId: string, part: string, fd: FormData): Promise<ActionResult> {
  return adminAction(
    "save scenario part",
    async (db) => toResult(await updateScenarioPart(db, idOf(packId), idOf(scenarioId), z.enum(SCENARIO_PARTS).parse(part), formObject(fd))),
    fd,
  );
}

export async function moveScenarioAction(packId: string, scenarioId: string, dir: string): Promise<ActionResult> {
  return adminAction("move scenario", async (db) => {
    await moveScenario(db, idOf(packId), idOf(scenarioId), dirOf(dir));
    return { ok: true };
  });
}

export async function deleteScenarioAction(packId: string, scenarioId: string, back: boolean): Promise<ActionResult> {
  return adminAction("delete scenario", async (db) => {
    await deleteScenario(db, idOf(packId), idOf(scenarioId));
    return { ok: true, redirectTo: back ? `/admin/packs/${idOf(packId)}` : undefined };
  });
}
