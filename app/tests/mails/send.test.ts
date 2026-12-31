import { and, eq, isNull, notInArray } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Db } from "@/db/client";
import { giftCards, kvEntries, mailLog, orders } from "@/db/schema";
import { savePresentReceiver } from "@/domain/admin/orders";
import { createGiftCard, giftCardOfOrder } from "@/domain/gift-cards";
import { markPaid, placeBundleOrder, placeGiftCardOrder, placeOrder, placePresentOrder } from "@/domain/orders";
import { grantPack } from "@/domain/packs";
import { openPresent, presentOfOrder } from "@/domain/presents";
import { saveCompany, saveMailTexts } from "@/domain/mails";
import type { Mail, MailOptions, MailResult } from "@/server/mail";
import { mailBudget, mailLimit, sendMail } from "@/server/mail";
import { resetServerEnv } from "@/server/env";
import { MAX_ATTEMPTS, sendDueGiftMails, sendDuePresentMails, sendGiftMail, sendLoginMail, sendMissedOrderMails, sendOnce, sendOrderMail, sendPaidMails, sendPresentMail, sweepMailLog } from "@/server/mails/send";
import type { PaymentProvider } from "@/server/payments/provider";
import { mockProvider } from "@/server/payments/mock";
import { handleNotify, returnView } from "@/server/payments/routes";
import { makePack, makeTestDb, makeUser, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});
beforeEach(async () => {
  await db.delete(mailLog);
});

/** A post office that writes down what it gets and answers with `answer`. */
function post(answer: MailResult = { ok: true }) {
  const sent: { mail: Mail; opts?: MailOptions }[] = [];
  const send = async (_db: unknown, mail: Mail, opts?: MailOptions) => {
    sent.push({ mail, opts });
    return answer;
  };
  return { sent, send };
}
const mail: Mail = { to: "someone@example.com", subject: "S", text: "T" };
const rowOf = async (key: string) => (await db.select().from(mailLog).where(eq(mailLog.key, key)))[0];

async function paidOrder({ immediateAccess = true, locale = "et" as const, priceCents = 690, provider = "mock" } = {}) {
  const user = await makeUser(db);
  const pack = await makePack(db, { slug: `julge-${Math.random().toString(36).slice(2, 7)}`, title: tx("Julge veidi", "Dare a little"), priceCents });
  const r = await placeOrder(db, { user, pack, provider, locale, prefix: "SG-", immediateAccess });
  if (r.kind !== "pending") throw new Error(r.kind);
  await markPaid(db, r.order.reference, { amountCents: r.order.amountCents, currency: "EUR" });
  return { user, pack, order: r.order };
}

describe("one letter, once", () => {
  test("the second call sends nothing", async () => {
    const p = post();
    expect(await sendOnce(db, { key: "k1", kind: "order", send: p.send }, async () => mail)).toBe("sent");
    expect(await sendOnce(db, { key: "k1", kind: "order", send: p.send }, async () => mail)).toBe("already");
    expect(p.sent).toHaveLength(1);
    expect(p.sent[0].opts?.key).toBe("k1");
    expect((await rowOf("k1")).sentAt).not.toBeNull();
  });

  test("two at the same moment: one of them sends", async () => {
    const p = post();
    const both = await Promise.all([1, 2].map(() => sendOnce(db, { key: "k2", kind: "order", send: p.send }, async () => mail)));
    expect(both.sort()).toEqual(["already", "sent"]);
    expect(p.sent).toHaveLength(1);
  });

  test("a failed one is tried again, but not for ever", async () => {
    const bad = post({ ok: false, reason: "failed" });
    for (let i = 0; i < MAX_ATTEMPTS + 2; i++) await sendOnce(db, { key: "k3", kind: "order", send: bad.send }, async () => mail);
    expect(bad.sent).toHaveLength(MAX_ATTEMPTS);
    expect((await rowOf("k3")).status).toBe("failed");
  });

  test("a letter that cannot be made counts as failed and throws nothing", async () => {
    const p = post();
    expect(
      await sendOnce(db, { key: "k4", kind: "order", send: p.send }, async () => {
        throw new Error("no");
      }),
    ).toBe("failed");
    expect(await sendOnce(db, { key: "k4", kind: "order", send: p.send }, async () => mail)).toBe("sent");
  });

  test("one left half-way by a request that died is taken over after ten minutes", async () => {
    const p = post();
    const now = new Date();
    await db.insert(mailLog).values({ key: "k5", kind: "order", status: "sending", updatedAt: new Date(now.getTime() - 5 * 60_000) });
    expect(await sendOnce(db, { key: "k5", kind: "order", send: p.send, now }, async () => mail)).toBe("already");
    expect(await sendOnce(db, { key: "k5", kind: "order", send: p.send, now: new Date(now.getTime() + 6 * 60_000) }, async () => mail)).toBe("sent");
  });

  test("an offer held back by the day's share leaves no trace, so the next run sends it", async () => {
    const held = post({ ok: false, reason: "daily_cap" });
    expect(await sendOnce(db, { key: "k6", kind: "remind", share: "offer", send: held.send }, async () => mail)).toBe("held");
    expect(held.sent[0].opts?.share).toBe("offer");
    expect(await rowOf("k6")).toBeUndefined();
  });
});

describe("the purchase letter", () => {
  test("goes to the buyer in the order's language with what the law wants in it", async () => {
    const { user, pack, order } = await paidOrder();
    const p = post();
    expect(await sendOrderMail(db, order.id, p.send)).toBe("sent");
    const { mail: m } = p.sent[0];
    expect(m.to).toBe(user.email);
    expect(m.subject).toBe("Sinu ost on kinnitatud");
    expect(m.text).toContain(order.reference);
    expect(m.text).toContain("Julge veidi");
    expect(m.text).toContain("6,90");
    expect(m.text).toContain("14-päevast tagastusõigust sel juhul ei ole");
    expect(m.html).toContain(`/et/play/${pack.slug}`);
    expect(await sendOrderMail(db, order.id, p.send)).toBe("already");
  });

  test("an order without the tick gets no such sentence", async () => {
    const { order } = await paidOrder({ immediateAccess: false });
    const p = post();
    await sendOrderMail(db, order.id, p.send);
    expect(p.sent[0].mail.text).not.toContain("14-päevast");
  });

  test("an unpaid order gets no letter", async () => {
    const user = await makeUser(db);
    const pack = await makePack(db, { priceCents: 690 });
    const r = await placeOrder(db, { user, pack, provider: "mock", locale: "et", prefix: "SG-", immediateAccess: true });
    if (r.kind !== "pending") throw new Error(r.kind);
    const p = post();
    expect(await sendOrderMail(db, r.order.id, p.send)).toBe("skipped");
    expect(p.sent).toHaveLength(0);
    expect(await rowOf(`order:${r.order.id}`)).toBeUndefined();
  });

  test("the bundle's letter names its three packs in world order", async () => {
    const user = await makeUser(db);
    const packs = [
      await makePack(db, { world: "room", kind: "scenarios", title: tx("Starter"), priceCents: 990 }),
      await makePack(db, { world: "questions", kind: "questions", title: tx("Pärast pimedat"), priceCents: 690 }),
      await makePack(db, { world: "games", kind: "challenge", title: tx("Kuum valik"), priceCents: 690 }),
    ];
    const r = await placeBundleOrder(db, { user, packs, bundlePriceCents: 1990, provider: "mock", locale: "et", prefix: "SG-", immediateAccess: true });
    if (r.kind !== "pending") throw new Error(r.kind);
    await markPaid(db, r.order.reference, { amountCents: r.order.amountCents, currency: "EUR" });
    const p = post();
    expect(await sendOrderMail(db, r.order.id, p.send)).toBe("sent");
    const { text } = p.sent[0].mail;
    const at = ["Pärast pimedat", "Kuum valik", "Starter"].map((t) => text.indexOf(t));
    expect(at.every((i) => i > 0)).toBe(true);
    expect(at).toEqual([...at].sort((a, b) => a - b));
    expect((await rowOf(`order:${r.order.id}`)).kind).toBe("bundle");
  });

  test("the daily run sends the ones that never went out, and only those", async () => {
    await db.delete(orders);
    const missed = await paidOrder();
    const failed = await paidOrder();
    const done = await paidOrder();
    const before = await paidOrder({ immediateAccess: false });
    const old = await paidOrder();
    await db.update(orders).set({ paidAt: new Date(Date.now() - 5 * 86_400_000) }).where(eq(orders.id, old.order.id));
    await sendOrderMail(db, failed.order.id, post({ ok: false, reason: "failed" }).send);
    await sendOrderMail(db, done.order.id, post().send);
    const p = post();
    expect(await sendMissedOrderMails(db, p.send)).toBe(2);
    expect(p.sent.map((s) => s.mail.to).sort()).toEqual([missed.user.email, failed.user.email].sort());
    expect(before.order.immediateAccessAt).toBeNull();
    expect(await sendMissedOrderMails(db, p.send)).toBe(0);
  });

  test("both doors a payment comes in by tell about it: the notification and the return page", async () => {
    const { user, order } = await paidOrder({ provider: "montonio" });
    const told: string[] = [];
    const onPaid = (o: { id: string }) => void told.push(o.id);
    const event = { reference: order.reference, status: "paid" as const, amountCents: order.amountCents, currency: "EUR", providerOrderId: null };
    const provider: PaymentProvider = { ...mockProvider({ referencePrefix: "SG-" }), name: "montonio", verifyNotification: async () => ({ ok: true as const, event }), verifyReturn: async () => ({ ok: true as const, event }) };
    await handleNotify(new Request("https://s.example/n", { method: "POST", body: "{}" }), { db, provider, onPaid });
    await returnView(db, provider, new URLSearchParams({ "order-token": "x" }), user.id, new Date(), onPaid);
    expect(told).toEqual([order.id, order.id]);
  });
});

describe("the sign-in letter", () => {
  test("has the code in the subject, says the owner's words, and is counted without the address", async () => {
    expect((await saveMailTexts(db, "login", { subject: { et: "Kood {kood}" }, heading: {}, text: {}, button: {} })).ok).toBe(true);
    await saveCompany(db, { name: "Test OÜ", regCode: "123", email: "abi@example.com" });
    const p = post();
    const r = await sendLoginMail(db, { to: "someone@example.com", locale: "et", link: "https://s.example/l", code: "482915" }, p.send);
    expect(r.ok).toBe(true);
    const m = p.sent[0].mail;
    expect(m.subject).toBe("Kood 482915");
    expect(m.replyTo).toBe("abi@example.com");
    expect(m.text).toContain("Test OÜ, reg 123");
    expect(m.text).toContain("https://s.example/l");
    const rows = await db.select().from(mailLog);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain("someone");
  });

  test("asked for from the installed app: the code alone, no button that would open the browser", async () => {
    const p = post();
    for (const locale of ["et", "en", "ru"] as const) await sendLoginMail(db, { to: "someone@example.com", locale, link: null, code: "482915" }, p.send);
    expect(p.sent).toHaveLength(3);
    for (const { mail } of p.sent) {
      expect(mail.text).toContain("482915");
      expect(mail.text).not.toContain("login/confirm");
      expect(mail.text).not.toMatch(/Või vajuta nuppu|Or tap the button|Или нажмите на кнопку/);
      expect(mail.html).not.toContain("border-radius:999px");
    }
  });

  test("goes out with the default words when the owner's cannot be read", async () => {
    const broken = { select: () => { throw new Error("db down"); }, insert: () => { throw new Error("db down"); } };
    const p = post();
    await expect(sendLoginMail(broken as never, { to: "a@example.com", locale: "en", link: "https://s.example/l", code: "111222" }, p.send)).resolves.toEqual({ ok: true });
    expect(p.sent[0].mail.subject).toBe("Your code: 111222");
  });
});

describe("the day's limit", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetServerEnv();
  });

  test("90 a day: offers leave 30 of it alone, a campaign 9 more, sign-ins 9; a small and a large limit keep the same order", () => {
    expect(mailBudget({ MAIL_DAILY_CAP: undefined })).toEqual({ cap: 90, reserve: 30, purchases: 9, reminders: 9 });
    expect(mailBudget({ MAIL_DAILY_CAP: "30" })).toEqual({ cap: 30, reserve: 10, purchases: 3, reminders: 3 });
    expect(mailBudget({ MAIL_DAILY_CAP: "1000" })).toEqual({ cap: 1000, reserve: 200, purchases: 100, reminders: 100 });
    expect(mailBudget({ MAIL_DAILY_CAP: "x" }).cap).toBe(90);
    for (const cap of ["1", "5", "30", "90", "200", "5000"]) {
      const b = mailBudget({ MAIL_DAILY_CAP: cap });
      const [campaign, offer, login, purchase] = [mailLimit("campaign", b), mailLimit("offer", b), mailLimit("login", b), mailLimit(undefined, b)];
      expect(campaign <= offer && offer <= login && login <= purchase && login > 0, cap).toBe(true);
    }
  });

  test("a flood of sign-in requests stops before the purchase letters' share, and nothing passes the limit", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-only");
    resetServerEnv();
    const fetched = vi.spyOn(globalThis, "fetch").mockImplementation(async () => Response.json({ id: "x" }));
    const key = `mail:${new Date().toISOString().slice(0, 10)}`;
    const at = async (n: number) => {
      await db.delete(kvEntries).where(eq(kvEntries.key, key));
      await db.insert(kvEntries).values({ key, value: String(n), expiresAt: new Date(Date.now() + 86_400_000) });
    };
    await at(81);
    expect(await sendMail(db, mail, { share: "login" })).toEqual({ ok: false, reason: "daily_cap" });
    expect(await sendMail(db, mail, { share: "offer" })).toEqual({ ok: false, reason: "daily_cap" });
    expect(fetched).not.toHaveBeenCalled();
    expect(await sendMail(db, mail)).toEqual({ ok: true });
    await at(90);
    expect(await sendMail(db, mail)).toEqual({ ok: false, reason: "daily_cap" });
    expect(fetched).toHaveBeenCalledTimes(1);
    fetched.mockRestore();
  });
});

test("a purchase letter that met the day's limit goes out with the morning's run", async () => {
  const { order } = await paidOrder();
  expect(await sendOrderMail(db, order.id, post({ ok: false, reason: "daily_cap" }).send)).toBe("held");
  const p = post();
  await sendMissedOrderMails(db, p.send);
  expect((await rowOf(`order:${order.id}`)).status).toBe("sent");
});

test("the log is emptied after 400 days", async () => {
  await db.insert(mailLog).values([
    { key: "old", kind: "order", createdAt: new Date(Date.now() - 401 * 86_400_000) },
    { key: "new", kind: "order" },
  ]);
  expect(await sweepMailLog(db)).toBe(1);
  expect((await db.select().from(mailLog)).map((r) => r.key)).toEqual(["new"]);
});

describe("gift cards", () => {
  const details = { amountCents: 2500, recipientEmail: "friend@example.com", senderName: "Mark", message: "Head õhtut!", sendAt: null as Date | null };
  const later = new Date(Date.now() + 5 * 86_400_000);

  async function bought(sendAt: Date | null = null) {
    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { user, gift: { ...details, sendAt }, provider: "mock", locale: "et", prefix: "SG-" });
    await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" });
    return { user, order, card: (await giftCardOfOrder(db, order.id))! };
  }
  const given = (sendAt: Date | null = null) => createGiftCard(db, { ...details, sendAt, locale: "et", orderId: null });
  const read = async (id: string) => (await db.select().from(giftCards).where(eq(giftCards.id, id)))[0];

  test("a paid one brings two letters, once: the buyer's confirmation and the card to the person it is for", async () => {
    const { user, order, card } = await bought();
    const p = post();
    await sendPaidMails(db, order.id, p.send);
    await sendPaidMails(db, order.id, p.send);
    expect(p.sent.map((s) => s.mail.to)).toEqual([user.email, "friend@example.com"]);
    const theirs = p.sent[1].mail;
    for (const word of [card.code, "Mark", "Head õhtut!"]) expect(theirs.text).toContain(word);
    // what it cost whom is the buyer's own business
    expect(theirs.text).not.toContain(user.email);
    expect(theirs.text).not.toContain(order.reference);
    expect((await read(card.id)).sentAt).not.toBeNull();
  });

  test("one with a day waits for it; the buyer hears at once; the morning run of that day sends it, once", async () => {
    const { user, order, card } = await bought(later);
    const p = post();
    await sendPaidMails(db, order.id, p.send);
    expect(p.sent.map((s) => s.mail.to)).toEqual([user.email]);
    expect(await sendDueGiftMails(db, p.send)).toBe(0);
    const thatDay = new Date(later.getTime() + 6 * 3_600_000);
    expect(await sendDueGiftMails(db, p.send, thatDay)).toBe(1);
    expect(await sendDueGiftMails(db, p.send, thatDay)).toBe(0);
    expect(p.sent[1].mail.text).toContain(card.code);
  });

  test("one that is not paid for, or stopped, is never sent, not even when asked again", async () => {
    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { user, gift: details, provider: "mock", locale: "et", prefix: "SG-" });
    const unpaid = (await giftCardOfOrder(db, order.id))!;
    const stopped = await given();
    await db.update(giftCards).set({ voidedAt: new Date() }).where(eq(giftCards.id, stopped.id));
    const p = post();
    for (const c of [unpaid, stopped]) for (const again of [false, true]) expect(await sendGiftMail(db, c.id, p.send, new Date(), again)).toBe("skipped");
    expect(await sendDueGiftMails(db, p.send)).toBe(0);
    expect(p.sent).toHaveLength(0);
  });

  test("the owner can send it again, as often as needed, and before its day; its day then sends nothing more", async () => {
    const card = await given(later);
    const p = post();
    expect(await sendGiftMail(db, card.id, p.send, new Date(), true)).toBe("sent");
    expect(await sendGiftMail(db, card.id, p.send, new Date(), true)).toBe("sent");
    expect(await sendDueGiftMails(db, p.send, new Date(later.getTime() + 1))).toBe(0);
    expect(p.sent).toHaveLength(2);
  });

  test("an order its gift card no longer covered gets no \"the pack is yours\"", async () => {
    const user = await makeUser(db);
    const card = await given();
    const r = await placeOrder(db, { user, pack: await makePack(db, { priceCents: 9900 }), cardInput: card.code, provider: "mock", locale: "et", prefix: "SG-", immediateAccess: true });
    if (r.kind !== "pending") throw new Error(r.kind);
    await db.update(giftCards).set({ voidedAt: new Date() }).where(eq(giftCards.id, card.id));
    await markPaid(db, r.order.reference, { amountCents: r.order.amountCents, currency: "EUR" });
    const p = post();
    expect(await sendOrderMail(db, r.order.id, p.send)).toBe("skipped");
    expect(p.sent).toHaveLength(0);
  });

  test("the morning run sends the longest waiting first, and stops at the day's limit", async () => {
    const [second, first] = [await given(later), await given(new Date(later.getTime() - 86_400_000))];
    const seen: string[] = [];
    const send = async (_db: unknown, m: Mail): Promise<MailResult> => {
      if (seen.length === 1) return { ok: false, reason: "daily_cap" };
      seen.push(m.text);
      return { ok: true };
    };
    const thatDay = new Date(later.getTime() + 1);
    await db.update(giftCards).set({ sentAt: new Date() }).where(and(isNull(giftCards.sentAt), notInArray(giftCards.id, [first.id, second.id])));
    expect(await sendDueGiftMails(db, send, thatDay)).toBe(1);
    expect(seen[0]).toContain(first.code);
    // the one held back is not forgotten
    expect((await read(second.id)).sentAt).toBeNull();
    expect(await sendDueGiftMails(db, post().send, thatDay)).toBe(1);
  });

  test("one that did not go out is sent by the morning run", async () => {
    const card = await given();
    expect(await sendGiftMail(db, card.id, post({ ok: false, reason: "failed" }).send)).toBe("failed");
    expect(await sendGiftMail(db, (await given()).id, post({ ok: false, reason: "daily_cap" }).send)).toBe("held");
    const p = post();
    expect(await sendDueGiftMails(db, p.send)).toBe(2);
    expect((await read(card.id)).sentAt).not.toBeNull();
  });
});

describe("a present", () => {
  const details = { recipientEmail: "friend@example.com", senderName: "Mark", message: "Reedel?", sendAt: null };
  async function buyPresent(over: Partial<{ recipientEmail: string | null; sendAt: Date | null }> = {}, now = new Date()) {
    const user = await makeUser(db);
    const pack = await makePack(db, { title: tx("Starter"), priceCents: 990 });
    const order = await placePresentOrder(db, { user, packs: [pack], priceCents: 990, present: { ...details, ...over }, provider: "mock", locale: "et", prefix: "SG-", now });
    await markPaid(db, order.reference, { amountCents: 990, currency: "EUR" }, now);
    return { user, order, present: (await presentOfOrder(db, order.id))! };
  }

  test("a paid one brings two letters, once: the confirmation with the link, and the receiver's, whose subject names no game", async () => {
    const { user, order, present } = await buyPresent();
    const p = post();
    await sendPaidMails(db, order.id, p.send);
    await sendPaidMails(db, order.id, p.send);
    expect(p.sent.map((s) => s.mail.to)).toEqual([user.email, "friend@example.com"]);
    const [bought, gift] = p.sent.map((s) => s.mail);
    for (const m of [bought, gift]) expect(m.text).toContain(`/et/gift/${present.token}`);
    expect(bought.text).toContain("Makstud: 9,90");
    expect(gift.subject).toBe("Sulle on kingitus");
    expect(gift.subject).not.toContain("Starter");
    expect(gift.text).toContain("Mark kinkis sulle mängu kahele.");
    expect(gift.text).toContain("„Reedel?”");
    expect(gift.text).not.toContain(user.email);
    expect(gift.text).not.toContain("9,90");
    expect((await presentOfOrder(db, order.id))!.sentAt).not.toBeNull();
    // the secret is in no key of the log
    expect(JSON.stringify(await db.select().from(mailLog))).not.toContain(present.token);
  });

  test("passed on as a link: only the buyer's letter", async () => {
    const { user, order } = await buyPresent({ recipientEmail: null });
    const p = post();
    await sendPaidMails(db, order.id, p.send);
    expect(p.sent.map((s) => s.mail.to)).toEqual([user.email]);
    expect(p.sent[0].mail.text).toContain("Annad lingi ise");
    expect(await sendDuePresentMails(db, p.send)).toBe(0);
  });

  test("one with a day waits for it, and is not sent at all when the link was opened before", async () => {
    const day = new Date(Date.now() + 5 * 86_400_000);
    const [waits, early] = [await buyPresent({ sendAt: day }), await buyPresent({ sendAt: day })];
    const p = post();
    for (const x of [waits, early]) await sendPaidMails(db, x.order.id, p.send);
    expect(p.sent.map((s) => s.mail.to)).toEqual([waits.user.email, early.user.email]);
    await openPresent(db, early.present.token, await makeUser(db), "et");
    const later = post();
    expect(await sendDuePresentMails(db, later.send)).toBe(0);
    expect(await sendDuePresentMails(db, later.send, new Date(day.getTime() + 3_600_000))).toBe(1);
    expect(await sendDuePresentMails(db, later.send, new Date(day.getTime() + 7_200_000))).toBe(0);
    expect(later.sent).toHaveLength(1);
  });

  test("the owner can send it again until it is opened; a lost letter and a lost confirmation go out in the morning", async () => {
    const { order, present } = await buyPresent();
    const bad = post({ ok: false, reason: "failed" });
    await sendPaidMails(db, order.id, bad.send);
    const p = post();
    expect(await sendMissedOrderMails(db, p.send)).toBeGreaterThanOrEqual(1);
    expect(await sendDuePresentMails(db, p.send)).toBe(1);
    expect(await sendPresentMail(db, present.id, p.send)).toBe("skipped");
    expect(await sendPresentMail(db, present.id, p.send, new Date(), true)).toBe("sent");
    await openPresent(db, present.token, await makeUser(db), "et");
    expect(await sendPresentMail(db, present.id, p.send, new Date(), true)).toBe("skipped");
  });

  test("a letter that went to a wrong address stops being a key: the right one gets a new link", async () => {
    const { order, present } = await buyPresent();
    const first = post();
    await sendPaidMails(db, order.id, first.send);
    // the same address again changes nothing
    expect(await savePresentReceiver(db, present.id, { recipientEmail: "Friend@example.com" })).toMatchObject({ ok: true });
    expect((await presentOfOrder(db, order.id))!.token).toBe(present.token);

    expect(await savePresentReceiver(db, present.id, { recipientEmail: "right@example.com" })).toMatchObject({ ok: true });
    const fixed = (await presentOfOrder(db, order.id))!;
    expect(fixed).toMatchObject({ recipientEmail: "right@example.com", sentAt: null });
    expect(fixed.token).not.toBe(present.token);
    expect(await openPresent(db, present.token, await makeUser(db), "et")).toEqual({ kind: "unknown" });

    // the right address gets its own letter, once, under another delivery key than the first
    const p = post();
    expect(await sendDuePresentMails(db, p.send)).toBe(1);
    expect(await sendDuePresentMails(db, p.send)).toBe(0);
    expect(p.sent.map((s) => s.mail.to)).toEqual(["right@example.com"]);
    expect(p.sent[0].mail.text).toContain(fixed.token);
    expect(p.sent[0].opts?.key).not.toBe(first.sent.at(-1)!.opts?.key);
    expect(await openPresent(db, fixed.token, await makeUser(db), "et")).toMatchObject({ kind: "done" });
  });

  test("an address put right before any letter keeps the link", async () => {
    const { order, present } = await buyPresent({ sendAt: new Date(Date.now() + 5 * 86_400_000) });
    await sendPaidMails(db, order.id, post().send);
    await savePresentReceiver(db, present.id, { recipientEmail: "right@example.com" });
    expect(await presentOfOrder(db, order.id)).toMatchObject({ recipientEmail: "right@example.com", token: present.token });
  });

  test("an address put right while the letter is on its way: that letter's link stops, and it does not count as sent", async () => {
    const { order, present } = await buyPresent();
    const slow = post();
    const r = await sendPresentMail(db, present.id, async (...a) => {
      await savePresentReceiver(db, present.id, { recipientEmail: "right@example.com" });
      return slow.send(...a);
    });
    expect(r).toBe("sent");
    const fixed = (await presentOfOrder(db, order.id))!;
    expect(fixed).toMatchObject({ recipientEmail: "right@example.com", sentAt: null });
    expect(fixed.token).not.toBe(present.token);
  });

  test("the gift card given for a game they had has its own letter, to the account that opened it", async () => {
    const { order, present } = await buyPresent();
    await sendPaidMails(db, order.id, post().send);
    const friend = await makeUser(db);
    await grantPack(db, friend.id, order.packId!, "purchase");
    const r = await openPresent(db, present.token, friend, "en");
    if (r.kind !== "done" || !r.card) throw new Error("no card");
    const p = post();
    expect(await sendGiftMail(db, r.card.id, p.send)).toBe("sent");
    expect(p.sent[0].mail).toMatchObject({ to: friend.email });
    expect(p.sent[0].mail.text).toContain(r.card.code);
  });
});
