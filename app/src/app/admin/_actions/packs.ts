"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { bulkCards, bulkSchema, addCard, deleteCard, moveCard, packKindOf, parseCard, updateCard } from "@/domain/admin/cards";
import { formObject } from "@/domain/admin/form";
import { createPack, deletePack, movePack, packFilterSchema, parsePack, updatePack } from "@/domain/admin/packs";
import { createScenario, deleteScenario, moveScenario, parseScenario, updateScenario } from "@/domain/admin/scenarios";
import { adminAction, idOf, invalid, toResult } from "../_lib/action";

// Packs, their cards and their scenarios. Every action checks the admin (adminAction) and validates its input.

const dirOf = (v: unknown): "up" | "down" => (v === "up" ? "up" : "down");

export async function savePackAction(packId: string | null, fd: FormData): Promise<ActionResult> {
  return adminAction("save pack", async (db) => {
    const parsed = parsePack(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    if (!packId) {
      const r = await createPack(db, parsed.value);
      return r.ok ? { ok: true, redirectTo: `/admin/packs/${r.value.id}` } : invalid(r.errors);
    }
    return toResult(await updatePack(db, idOf(packId), parsed.value));
  }, fd);
}

export async function movePackAction(packId: string, dir: string, filter: Record<string, string | undefined>): Promise<ActionResult> {
  return adminAction("move pack", async (db) => {
    await movePack(db, idOf(packId), dirOf(dir), packFilterSchema.parse(filter));
    return { ok: true };
  });
}

export async function deletePackAction(packId: string): Promise<ActionResult> {
  return adminAction("delete pack", async (db) => {
    const r = await deletePack(db, idOf(packId));
    return r.ok ? { ok: true, redirectTo: "/admin/packs" } : invalid(r.errors);
  });
}

// ---------------------------------------------------------------- cards

export async function addCardAction(packId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("add card", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    const parsed = parseCard(pack.kind, formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    await addCard(db, pack.id, parsed.value);
    return { ok: true, message: "Kaart lisatud." };
  });
}

export async function saveCardAction(packId: string, cardId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save card", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    const parsed = parseCard(pack.kind, formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    const found = await updateCard(db, pack.id, idOf(cardId), parsed.value);
    return found ? { ok: true, message: "Salvestatud." } : invalid({ _: "Kaarti ei leitud." });
  }, fd);
}

export async function moveCardAction(packId: string, cardId: string, dir: string): Promise<ActionResult> {
  return adminAction("move card", async (db) => {
    await moveCard(db, idOf(packId), idOf(cardId), dirOf(dir));
    return { ok: true };
  });
}

export async function deleteCardAction(packId: string, cardId: string): Promise<ActionResult> {
  return adminAction("delete card", async (db) => {
    await deleteCard(db, idOf(packId), idOf(cardId));
    return { ok: true };
  });
}

export async function bulkCardsAction(packId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("bulk cards", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    return toResult(await bulkCards(db, pack, bulkSchema.parse(formObject(fd))));
  });
}

// ---------------------------------------------------------------- scenarios

export async function saveScenarioAction(packId: string, scenarioId: string | null, fd: FormData): Promise<ActionResult> {
  return adminAction("save scenario", async (db) => {
    const pack = await packKindOf(db, idOf(packId));
    if (!pack) return invalid({ _: "Pakki ei leitud." });
    if (pack.kind !== "scenarios") return invalid({ _: "Stsenaariumid käivad ainult GAME ROOM pakki." });
    const parsed = parseScenario(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    if (!scenarioId) {
      const r = await createScenario(db, pack.id, parsed.value);
      return r.ok ? { ok: true, redirectTo: `/admin/packs/${pack.id}/scenarios/${r.value.id}` } : invalid(r.errors);
    }
    return toResult(await updateScenario(db, pack.id, idOf(scenarioId), parsed.value));
  }, fd);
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
