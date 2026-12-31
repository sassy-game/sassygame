"use server";

import { z } from "zod";
import type { ActionResult } from "@/components/admin/action-result";
import { createQuickCode, deleteCode, parseCode, saveCode, setCodeActive } from "@/domain/admin/codes";
import { createQuickCreator, deleteCreator, parseCreator, saveCreator, setCreatorActive } from "@/domain/admin/creators";
import { formObject } from "@/domain/admin/form";
import { getOrder, grantOrderPack, refundOrder } from "@/domain/admin/orders";
import { deleteUser, grantToUser, revokeFromUser } from "@/domain/admin/users";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider } from "@/server/payments";
import { recheckOrder } from "@/server/payments/recheck";
import { currentUser } from "@/server/session";
import { adminAction, idOf, invalid, toResult } from "../_lib/action";

// Discount codes, creators, orders and people.

export async function saveCodeAction(codeId: string | null, fd: FormData): Promise<ActionResult> {
  return adminAction("save code", async (db) => {
    const parsed = parseCode(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    const r = await saveCode(db, codeId ? idOf(codeId) : null, parsed.value);
    if (!r.ok) return invalid(r.errors);
    return codeId ? { ok: true, message: "Salvestatud." } : { ok: true, redirectTo: `/admin/codes/${r.value.id}` };
  }, fd);
}

/** "+ Uus kood" in the list: the code exists as soon as its text is valid; its row opens. */
export async function createCodeAction(text: string): Promise<ActionResult> {
  return adminAction("create code", async (db) => {
    const r = await createQuickCode(db, z.string().max(64).parse(text));
    return r.ok ? { ok: true, redirectTo: `/admin/codes#kood-${r.value.id}` } : invalid(r.errors);
  });
}

/** The list's "Aktiivne" switch. */
export async function setCodeActiveAction(codeId: string, on: boolean): Promise<ActionResult> {
  return adminAction("set code active", async (db) =>
    (await setCodeActive(db, idOf(codeId), z.boolean().parse(on))) ? { ok: true } : invalid({ _: "Koodi ei leitud." }),
  );
}

export async function deleteCodeAction(codeId: string): Promise<ActionResult> {
  return adminAction("delete code", async (db) => {
    await deleteCode(db, idOf(codeId));
    return { ok: true, redirectTo: "/admin/codes" };
  });
}

/** "+ Uus looja" in the list: the creator exists as soon as the name is there; its row opens. */
export async function createCreatorAction(name: string): Promise<ActionResult> {
  return adminAction("create creator", async (db) => {
    const r = await createQuickCreator(db, z.string().max(200).parse(name));
    return r.ok ? { ok: true, redirectTo: `/admin/creators#looja-${r.value.id}` } : invalid(r.errors);
  });
}

/** The list's "Aktiivne (link töötab)" switch. */
export async function setCreatorActiveAction(creatorId: string, on: boolean): Promise<ActionResult> {
  return adminAction("set creator active", async (db) =>
    (await setCreatorActive(db, idOf(creatorId), z.boolean().parse(on))) ? { ok: true } : invalid({ _: "Loojat ei leitud." }),
  );
}

export async function deleteCreatorAction(creatorId: string): Promise<ActionResult> {
  return adminAction("delete creator", async (db) => {
    const r = await deleteCreator(db, idOf(creatorId));
    return r.ok ? { ok: true, redirectTo: "/admin/creators" } : invalid(r.errors);
  });
}

export async function saveCreatorAction(creatorId: string | null, fd: FormData): Promise<ActionResult> {
  return adminAction("save creator", async (db) => {
    const parsed = parseCreator(formObject(fd));
    if (!parsed.ok) return invalid(parsed.errors);
    const r = await saveCreator(db, creatorId ? idOf(creatorId) : null, parsed.value);
    if (!r.ok) return invalid(r.errors);
    return creatorId ? { ok: true, message: "Salvestatud." } : { ok: true, redirectTo: `/admin/creators/${r.value.id}` };
  }, fd);
}

export async function refundOrderAction(orderId: string): Promise<ActionResult> {
  return adminAction("refund order", async (db) => toResult(await refundOrder(db, idOf(orderId))));
}

/** "Kontrolli makset": asks the payment provider about an order still waiting, and settles it as its notice would have. */
export async function checkOrderAction(orderId: string): Promise<ActionResult> {
  return adminAction("check payment", async (db) => {
    const row = await getOrder(db, idOf(orderId));
    if (!row) return invalid({ _: "Tellimust ei leitud." });
    if (row.order.status !== "pending") return { ok: true, message: "See tellimus ei ole enam ootel." };
    switch (await recheckOrder(db, paymentProvider(), row.order, letterAfterPaid)) {
      case "paid":
      // its notice came while we were asking
      case "already":
        return { ok: true, message: "Raha on laekunud. Tellimus on makstud ja ostja sai oma ostu kätte." };
      case "short":
        return { ok: true, message: "Raha on laekunud, aga kinkekaardi osa oli vahepeal kulunud. Tagasta raha või anna pakk käsitsi." };
      case "failed":
        return { ok: true, message: "Makset ei tulnud. Tellimus on suletud." };
      case "pending":
        return { ok: true, message: "Montonio ootab makset veel. Uuri uuesti mõne tunni pärast." };
      case "mismatch":
        return invalid({ _: "Montonios on selle tellimuse eest teine summa. Vaata makse Montonios üle." });
      default:
        return invalid({ _: "Montonio ei öelnud selle makse kohta midagi. Proovi mõne minuti pärast uuesti." });
    }
  });
}

export async function grantOrderAction(orderId: string): Promise<ActionResult> {
  return adminAction("grant order pack", async (db) => toResult(await grantOrderPack(db, idOf(orderId))));
}

export async function grantUserPackAction(userId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("grant pack", async (db) => {
    const packId = z.uuid().safeParse(fd.get("packId"));
    if (!packId.success) return invalid({ packId: "Vali pakk." });
    return toResult(await grantToUser(db, idOf(userId), packId.data));
  });
}

export async function revokeUserPackAction(userId: string, packId: string): Promise<ActionResult> {
  return adminAction("revoke pack", async (db) => {
    await revokeFromUser(db, idOf(userId), idOf(packId));
    return { ok: true };
  });
}

export async function deleteUserAction(userId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("delete user", async (db) => {
    const id = idOf(userId);
    const me = await currentUser();
    if (me?.id === id) return invalid({ _: "Oma kontot ei saa siit kustutada." });
    const confirmEmail = z.string().max(254).catch("").parse(fd.get("confirmEmail"));
    const r = await deleteUser(db, id, confirmEmail);
    return r.ok ? { ok: true, redirectTo: "/admin/users?deleted=1" } : invalid(r.errors);
  });
}
