"use server";

import type { ActionResult } from "@/components/admin/action-result";
import { formObject } from "@/domain/admin/form";
import { giftCardByCode, giveGiftCard, saveGiftCard, saveGiftShop, stopGiftCard } from "@/domain/admin/gift-cards";
import { savePresentReceiver } from "@/domain/admin/orders";
import { sendGiftMail, sendPresentMail, type Sent } from "@/server/mails/send";
import { allow } from "@/server/ratelimit";
import { adminAction, idOf, invalid, quietAction, toResult } from "../_lib/action";

// Kinkekaardid: giving a card, putting its address right, sending its letter again, stopping it, the store's amounts.
// Tellimused: the same two for a present (a pack or the bundle bought for someone).

/** "Kingi kaart": the card is made and its letter goes out (at once, or on the day chosen); its row opens. */
export async function giveGiftCardAction(fd: FormData): Promise<ActionResult> {
  return adminAction("give gift card", async (db) => {
    const r = await giveGiftCard(db, formObject(fd));
    if (!r.ok) return invalid(r.errors);
    // a letter that does not go out never fails the gift: the card's row says so, and the morning run tries again
    await sendGiftMail(db, r.value.id);
    return { ok: true, redirectTo: `/admin/gift-cards#kinkekaart-${r.value.id}` };
  });
}

/** The search for a code: sent here and not in the address, where it would stay in the history and the server's log. */
export async function findGiftCardAction(code: string) {
  return quietAction("find gift card", async (db) => ({ ok: true, value: await giftCardByCode(db, code) }));
}

export async function saveGiftCardAction(cardId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save gift card", async (db) => toResult(await saveGiftCard(db, idOf(cardId), formObject(fd))), fd);
}

const NOT_SENT: Record<Exclude<Sent, "sent">, string> = {
  already: "Kiri on juba teel.",
  held: "Tänane kirjade hulk on täis. Proovi homme uuesti.",
  failed: "Kirja saatmine ei õnnestunud. Proovi mõne minuti pärast uuesti.",
  skipped: "Kiri ei läinud teele: kaart ei kehti või kirju siit ei saadeta (saatmine töötab ainult veebis).",
};

export async function resendGiftCardAction(cardId: string): Promise<ActionResult> {
  return adminAction("send gift card again", async (db, admin) => {
    if (!(await allow(db, "mailProof", admin.id))) return invalid({ _: "Liiga palju kirju järjest. Proovi tunni aja pärast uuesti." });
    const sent = await sendGiftMail(db, idOf(cardId), undefined, new Date(), true);
    return sent === "sent" ? { ok: true, message: "Kiri läks teele." } : invalid({ _: NOT_SENT[sent] });
  });
}

export async function savePresentReceiverAction(presentId: string, fd: FormData): Promise<ActionResult> {
  return adminAction("save present receiver", async (db) => toResult(await savePresentReceiver(db, idOf(presentId), formObject(fd))), fd);
}

export async function resendPresentAction(presentId: string): Promise<ActionResult> {
  return adminAction("send present again", async (db, admin) => {
    if (!(await allow(db, "mailProof", admin.id))) return invalid({ _: "Liiga palju kirju järjest. Proovi tunni aja pärast uuesti." });
    const sent = await sendPresentMail(db, idOf(presentId), undefined, new Date(), true);
    if (sent === "skipped") return invalid({ _: "Kiri ei läinud teele: kingitus on juba avatud või kirju siit ei saadeta (saatmine töötab ainult veebis)." });
    return sent === "sent" ? { ok: true, message: "Kiri läks teele." } : invalid({ _: NOT_SENT[sent] });
  });
}

export async function stopGiftCardAction(cardId: string): Promise<ActionResult> {
  return adminAction("stop gift card", async (db) => toResult(await stopGiftCard(db, idOf(cardId))));
}

export async function saveGiftShopAction(fd: FormData): Promise<ActionResult> {
  return adminAction("save gift card amounts", async (db) => toResult(await saveGiftShop(db, formObject(fd))), fd);
}
