import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Db } from "@/db/client";
import { kvEntries, mailLog, orders } from "@/db/schema";
import { markPaid, placeBundleOrder, placeOrder } from "@/domain/orders";
import { saveCompany, saveMailTexts } from "@/domain/mails";
import type { Mail, MailOptions, MailResult } from "@/server/mail";
import { mailBudget, mailLimit, sendMail } from "@/server/mail";
import { resetServerEnv } from "@/server/env";
import { MAX_ATTEMPTS, sendLoginMail, sendMissedOrderMails, sendOnce, sendOrderMail, sweepMailLog } from "@/server/mails/send";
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

  test("90 a day: offers leave 30 of it alone, sign-ins 9; a small and a large limit keep the same order", () => {
    expect(mailBudget({ MAIL_DAILY_CAP: undefined })).toEqual({ cap: 90, reserve: 30, purchases: 9 });
    expect(mailBudget({ MAIL_DAILY_CAP: "30" })).toEqual({ cap: 30, reserve: 10, purchases: 3 });
    expect(mailBudget({ MAIL_DAILY_CAP: "1000" })).toEqual({ cap: 1000, reserve: 200, purchases: 100 });
    expect(mailBudget({ MAIL_DAILY_CAP: "x" }).cap).toBe(90);
    for (const cap of ["1", "5", "30", "90", "200", "5000"]) {
      const b = mailBudget({ MAIL_DAILY_CAP: cap });
      const [offer, login, purchase] = [mailLimit("offer", b), mailLimit("login", b), mailLimit(undefined, b)];
      expect(offer <= login && login <= purchase && login > 0, cap).toBe(true);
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
