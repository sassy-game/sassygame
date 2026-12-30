import { eq } from "drizzle-orm";
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest";
import type { Db } from "@/db/client";
import { discountCodes, mailLog, orderPacks, orders, settings, users } from "@/db/schema";
import { listCodes } from "@/domain/admin/codes";
import { checkCode } from "@/domain/discounts";
import { MAIL_KINDS } from "@/domain/mails";
import { offersOf, setOffers } from "@/domain/offers";
import { markPaid, placeOrder } from "@/domain/orders";
import { grantPack } from "@/domain/packs";
import { loadReminderSettings, parseReminderSettings, personalCode, REMINDER_DEFAULTS, saveReminderForm, sweepPersonalCodes, switchReminder } from "@/domain/reminders";
import { resetServerEnv } from "@/server/env";
import type { Mail, MailOptions, MailResult } from "@/server/mail";
import { sendMail } from "@/server/mail";
import { sendReminders } from "@/server/mails/remind";
import { sampleLetter } from "@/server/mails/sample";
import { makePack, makeTestDb, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});
beforeEach(async () => {
  for (const t of [mailLog, orderPacks, orders, discountCodes, settings, users]) await db.delete(t);
});

/** Saturday 26 December 2026, 18:30 in Tallinn: an evening run. */
const NOW = new Date("2026-12-26T16:30:00Z");
/** `days` evenings later. */
const evening = (days: number) => new Date(NOW.getTime() + days * 86_400_000);

let n = 0;
async function reader({ offers = true, locale = "et" } = {}) {
  const [row] = await db
    .insert(users)
    .values({ email: `reader${++n}@example.com`, locale, offersConsentAt: offers ? new Date("2026-12-01T10:00:00Z") : null })
    .returning();
  return row;
}
const pack = (over: Parameters<typeof makePack>[1] = {}) => makePack(db, { title: tx("Julge veidi", "Dare a little"), priceCents: 590, ...over });

type Status = (typeof orders.$inferInsert)["status"];
async function begun(user: { id: string; email: string }, p: { id: string; priceCents: number } | null, at: string, over: Partial<typeof orders.$inferInsert> & { status?: Status } = {}) {
  const [row] = await db
    .insert(orders)
    .values({ reference: `SG-${20_000_000 + ++n}`, userId: user.id, email: user.email, packId: p?.id ?? null, priceCents: p?.priceCents ?? 1990, amountCents: p?.priceCents ?? 1990, provider: "mock", createdAt: new Date(at), updatedAt: new Date(at), ...over })
    .returning();
  return row;
}

function post(answer: MailResult = { ok: true }) {
  const sent: { mail: Mail; opts?: MailOptions }[] = [];
  return { sent, send: async (_db: unknown, mail: Mail, opts?: MailOptions) => (sent.push({ mail, opts }), answer) };
}
const YESTERDAY = "2026-12-25T10:00:00Z";
const run = async (now = NOW) => {
  const p = post();
  return { out: await sendReminders(db, p.send, now), sent: p.sent };
};

describe("the first reminder", () => {
  test("goes the evening after, once, with today's price and a way out of the offers", async () => {
    const [user, p] = [await reader(), await pack({ priceCents: 690 })];
    const order = await begun(user, { ...p, priceCents: 590 }, YESTERDAY);
    const { out, sent } = await run();
    expect(out).toEqual({ first: 1, second: 0 });
    const { mail, opts } = sent[0];
    expect(mail.to).toBe(user.email);
    expect(mail.subject).toBe("Midagi jäi pooleli");
    expect(mail.html).toContain("Lõpeta ost, 6,90");
    expect(mail.text).toContain(`/et/checkout/${p.slug}`);
    expect(mail.text).toContain(`/et/offers?t=${user.mailToken}`);
    expect(mail.headers).toEqual({
      "List-Unsubscribe": expect.stringMatching(new RegExp(`^<https?://.+/api/mail/stop\\?t=${user.mailToken}>$`)),
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    });
    expect(opts).toEqual({ key: `remind1:${order.id}`, share: "offer" });
    expect((await run()).sent).toHaveLength(0);
    expect((await run(evening(1))).sent).toHaveLength(0);
  });

  test("late in the evening counts as that day; the same day's purchase waits; an old one is let be", async () => {
    const p = await pack();
    const [late, today, old] = [await reader(), await reader(), await reader()];
    await begun(late, p, "2026-12-25T21:50:00Z"); // 23:50 in Tallinn
    await begun(today, p, "2026-12-25T22:10:00Z"); // ten past midnight
    await begun(old, p, "2026-12-20T10:00:00Z");
    expect((await run()).sent.map((s) => s.mail.to)).toEqual([late.email]);
  });

  test("only to people who asked for offers", async () => {
    await begun(await reader({ offers: false }), await pack(), YESTERDAY);
    expect((await run()).sent).toHaveLength(0);
  });

  test("not to someone who has bought since, has the pack already, or whose pack is gone from the store", async () => {
    const [bought, given, gone] = [await reader(), await reader(), await reader()];
    const [p, q, archived] = [await pack(), await pack(), await pack({ status: "archived" })];
    await begun(bought, p, YESTERDAY);
    await begun(bought, q, "2026-12-25T10:05:00Z", { status: "paid", paidAt: new Date("2026-12-25T10:06:00Z") });
    await begun(given, p, YESTERDAY);
    await grantPack(db, given.id, p.id, "admin");
    await begun(gone, archived, YESTERDAY);
    // begun before, but paid after the unfinished one was begun
    const crossed = await reader();
    await begun(crossed, q, "2026-12-25T09:55:00Z", { status: "paid", paidAt: new Date("2026-12-25T10:01:00Z") });
    await begun(crossed, p, YESTERDAY);
    expect((await run()).sent).toHaveLength(0);
  });

  test("is about the newest unfinished purchase, and one person gets one series in two weeks", async () => {
    const [user, first, last] = [await reader(), await pack(), await pack({ title: tx("Pärast pimedat") })];
    await begun(user, first, "2026-12-25T10:00:00Z");
    await begun(user, last, "2026-12-25T11:00:00Z", { status: "cancelled" });
    const { sent } = await run();
    expect(sent).toHaveLength(1);
    expect(sent[0].mail.text).toContain(`/checkout/${last.slug}`);
    await begun(user, first, "2026-12-28T11:00:00Z");
    expect((await run(evening(3))).sent).toHaveLength(0);
    await begun(user, first, "2027-01-09T11:00:00Z");
    expect((await run(evening(15))).sent).toHaveLength(1);
  });

  test("keeps the discount code they had used, while it still works", async () => {
    const [a, b, p] = [await reader(), await reader({ locale: "en" }), await pack()];
    await db.insert(discountCodes).values([{ code: "MARIA20", percentOff: 20 }, { code: "OVER", percentOff: 20, endsAt: new Date("2026-12-26T00:00:00Z") }]);
    await begun(a, p, YESTERDAY, { discountCode: "MARIA20" });
    await begun(b, p, YESTERDAY, { discountCode: "OVER" });
    const text = Object.fromEntries((await run()).sent.map((s) => [s.mail.to, s.mail.text]));
    expect(text[a.email]).toContain(`/et/checkout/${p.slug}?code=MARIA20`);
    expect(text[a.email]).toContain("4,72");
    expect(text[b.email]).toContain(`/en/checkout/${p.slug}\n`);
    expect(text[b.email]).toContain("Finish for €5.90");
  });

  test("a bundle: its three packs, the bundle's price, and its own checkout", async () => {
    const user = await reader();
    const three = [
      await pack({ kind: "questions", world: "questions", priceCents: 890 }),
      await pack({ kind: "challenge", world: "games", priceCents: 890 }),
      await pack({ kind: "scenarios", world: "room", priceCents: 890 }),
    ];
    const order = await begun(user, null, YESTERDAY);
    await db.insert(orderPacks).values(three.map((p) => ({ orderId: order.id, packId: p.id, priceCents: p.priceCents })));
    const { sent } = await run();
    expect(sent[0].mail.text).toContain("19,90");
    for (const p of three) expect(sent[0].mail.text).toContain(p.slug);
    expect(sent[0].mail.text).toContain("/et/checkout/bundle?");
  });

  test("an unfinished gift card is not reminded of, and nothing goes when the letter is switched off", async () => {
    await begun(await reader(), null, YESTERDAY, { kind: "gift_card" });
    expect((await run()).sent).toHaveLength(0);
    await begun(await reader(), await pack(), YESTERDAY);
    await switchReminder(db, "remind1", false);
    expect((await run()).sent).toHaveLength(0);
  });

  test("the day's share for offers used up: it stops there, and the rest go the next evening", async () => {
    const p = await pack();
    for (let i = 0; i < 3; i++) await begun(await reader(), p, YESTERDAY);
    const full = post({ ok: false, reason: "daily_cap" });
    expect(await sendReminders(db, full.send, NOW)).toEqual({ first: 0, second: 0 });
    expect(full.sent).toHaveLength(1);
    expect((await run(evening(1))).sent).toHaveLength(3);
  });
});

describe("the second reminder", () => {
  /** Someone who got the first reminder this evening. */
  async function reminded(over: Parameters<typeof begun>[3] = {}) {
    const [user, p] = [await reader(), await pack()];
    const order = await begun(user, p, YESTERDAY, over);
    expect((await run()).out.first).toBe(1);
    return { user, pack: p, order };
  }

  test("goes out unless the owner switches it off", async () => {
    await reminded();
    await switchReminder(db, "remind2", false);
    expect((await run(evening(3))).sent).toHaveLength(0);
    await db.delete(settings);
    expect((await run(evening(3))).sent).toHaveLength(1);
  });

  test("three days after the first, with a code that works once, for this person and this pack only", async () => {
    const { user, pack: p } = await reminded();
    await switchReminder(db, "remind2", true);
    expect((await run(evening(2))).sent).toHaveLength(0);
    const { out, sent } = await run(evening(3));
    expect(out).toEqual({ first: 0, second: 1 });
    const { mail } = sent[0];
    const [code] = await db.select().from(discountCodes);
    expect(code.code).toMatch(/^TULE-[A-Z0-9]{4}$/);
    expect(mail.subject).toBe("Sinu valik, 10% soodsam");
    expect(mail.text).toContain("5,90\u00a0€ → 5,31\u00a0€");
    // sent on the 29th, works through the 1st
    expect(mail.text).toContain("Lõpeta ost hiljemalt 1.\u00a0jaanuaril.");
    expect(code.endsAt).toEqual(new Date("2027-01-01T21:59:59.999Z"));
    expect(mail.text).toContain(`/et/checkout/${p.slug}?code=${code.code}`);
    expect(mail.text).toContain(`/et/offers?t=${user.mailToken}`);

    const at = evening(4);
    const mine = { userId: user.id, packIds: [p.id] };
    const [other, else_] = [await reader(), await pack()];
    expect((await checkCode(db, code.code, at, mine)).ok).toBe(true);
    expect(await checkCode(db, code.code, at, { ...mine, userId: other.id })).toEqual({ ok: false, problem: "unknown" });
    expect(await checkCode(db, code.code, at, { ...mine, packIds: [else_.id] })).toEqual({ ok: false, problem: "otherPack" });
    expect(await checkCode(db, code.code, at, { ...mine, packIds: [p.id, else_.id] })).toEqual({ ok: false, problem: "otherPack" });
    expect(await checkCode(db, code.code, at)).toEqual({ ok: false, problem: "unknown" });
    expect(await checkCode(db, code.code, evening(7), mine)).toEqual({ ok: false, problem: "expired" });
    const base = { provider: "mock", locale: "et" as const, prefix: "SG-", now: at };
    expect(await placeOrder(db, { ...base, user: other, pack: p, codeInput: code.code })).toEqual({ kind: "code", problem: "unknown" });
    const r = await placeOrder(db, { ...base, user, pack: p, codeInput: code.code });
    if (r.kind !== "pending") throw new Error(r.kind);
    expect(r.order.amountCents).toBe(531);
    await markPaid(db, r.order.reference, { amountCents: 531, currency: "EUR" }, at);
    expect(await checkCode(db, code.code, at, mine)).toEqual({ ok: false, problem: "usedUp" });
    // the owner's list of codes stays hers
    expect(await listCodes(db)).toHaveLength(0);
  });

  test("not after buying, after stopping the offers, or when they had a discount already", async () => {
    const bought = await reminded();
    await begun(bought.user, bought.pack, "2026-12-27T10:00:00Z", { status: "paid", paidAt: new Date("2026-12-27T10:01:00Z") });
    const stopped = await reminded();
    await setOffers(db, stopped.user.mailToken, false);
    await db.insert(discountCodes).values({ code: "MARIA20", percentOff: 20 });
    await reminded({ discountCode: "MARIA20" });
    await switchReminder(db, "remind2", true);
    expect((await run(evening(3))).sent).toHaveLength(0);
  });

  test("tried the same pack again: still goes, but not on the day they try; begun another pack: does not", async () => {
    const [again, today, other] = [await reminded(), await reminded(), await reminded()];
    await begun(again.user, again.pack, "2026-12-27T10:00:00Z");
    await begun(today.user, today.pack, "2026-12-29T16:20:00Z");
    await begun(other.user, await pack(), "2026-12-27T10:00:00Z");
    await switchReminder(db, "remind2", true);
    expect((await run(evening(3))).sent.map((s) => s.mail.to)).toEqual([again.user.email]);
  });

  test("a letter that failed goes with the same code the next evening, its days counted anew", async () => {
    const { user, pack: p } = await reminded();
    await switchReminder(db, "remind2", true);
    await sendReminders(db, post({ ok: false, reason: "failed" }).send, evening(3));
    const [before] = await db.select().from(discountCodes);
    const { sent } = await run(evening(4));
    const codes = await db.select().from(discountCodes);
    expect(codes).toHaveLength(1);
    expect(codes[0].code).toBe(before.code);
    expect(sent[0].mail.text).toContain(before.code);
    expect(sent[0].mail.text).toContain("2.\u00a0jaanuaril");
    // two at once never make two codes that both work for long: the open one is found again
    expect((await personalCode(db, { userId: user.id, packId: p.id, percent: 15, validDays: 1 }, evening(4))).code).toBe(before.code);
  });
});

describe("its settings", () => {
  test("what the owner chose; anything broken falls back", async () => {
    expect(await loadReminderSettings(db)).toEqual(REMINDER_DEFAULTS);
    expect(await saveReminderForm(db, "remind2", { on: "on", days: "4", percent: "15", validDays: "5" })).toMatchObject({ ok: true });
    expect((await loadReminderSettings(db)).remind2).toEqual({ on: true, days: 4, percent: 15, validDays: 5 });
    // a switch in a form that is off sends nothing
    await saveReminderForm(db, "remind1", { days: "2" });
    expect(await loadReminderSettings(db)).toEqual({ remind1: { on: false, days: 2 }, remind2: { on: true, days: 4, percent: 15, validDays: 5 } });
    expect((await saveReminderForm(db, "remind2", { days: "4", percent: "90", validDays: "5" })).ok).toBe(false);
    expect(parseReminderSettings({ remind1: "?", remind2: { on: true, days: 99 } })).toEqual({ remind1: REMINDER_DEFAULTS.remind1, remind2: { ...REMINDER_DEFAULTS.remind2, on: true } });
  });

  test("the picture in the admin follows them", async () => {
    await pack({ priceCents: 1000 });
    await saveReminderForm(db, "remind2", { days: "3", percent: "25", validDays: "2" });
    const letter = await sampleLetter(db, "remind2", "ru", undefined, NOW);
    expect(letter.subject).toBe("Ваш выбор на 25% дешевле");
    expect(letter.text).toContain("28\u00a0декабря");
  });

  test("every letter can be drawn in every language, with nothing left in curly brackets", async () => {
    await pack();
    for (const kind of MAIL_KINDS) for (const l of ["et", "en", "ru"] as const) {
      const { subject, text } = await sampleLetter(db, kind, l, undefined, NOW);
      expect(subject + text).not.toMatch(/[{}]/);
    }
  });
});

describe("stopping the offers from a letter", () => {
  test("the link stops and restarts one person's offers, and an unknown one does nothing", async () => {
    const [user, other] = [await reader(), await reader()];
    expect(await offersOf(db, user.mailToken)).toEqual({ on: true });
    await setOffers(db, user.mailToken, false);
    expect(await offersOf(db, user.mailToken)).toEqual({ on: false });
    expect(await offersOf(db, other.mailToken)).toEqual({ on: true });
    await setOffers(db, user.mailToken, true, NOW);
    expect((await db.select().from(users).where(eq(users.id, user.id)))[0].offersConsentAt).toEqual(NOW);
    // on already: the day they asked first stays
    await setOffers(db, other.mailToken, true, NOW);
    expect((await db.select().from(users).where(eq(users.id, other.id)))[0].offersConsentAt).toEqual(other.offersConsentAt);
    for (const bad of ["", "x", null, crypto.randomUUID()]) {
      expect(await offersOf(db, bad)).toBeNull();
      await setOffers(db, bad, false);
    }
    expect(await offersOf(db, other.mailToken)).toEqual({ on: true });
  });

  test("old personal codes are cleared away, the owner's own never", async () => {
    const [user, p] = [await reader(), await pack()];
    await personalCode(db, { userId: user.id, packId: p.id, percent: 10, validDays: 3 }, NOW);
    await db.insert(discountCodes).values({ code: "OLD", percentOff: 10, endsAt: new Date("2020-01-01") });
    expect(await sweepPersonalCodes(db, evening(60))).toBe(0);
    expect(await sweepPersonalCodes(db, evening(120))).toBe(1);
    expect((await listCodes(db)).map((c) => c.code.code)).toEqual(["OLD"]);
  });
});

describe("what Resend gets", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    resetServerEnv();
  });
  test("the headers of the mail program's own unsubscribe button", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_test");
    resetServerEnv();
    const fetched = vi.fn(async () => Response.json({ id: "1" }));
    vi.stubGlobal("fetch", fetched);
    const headers = { "List-Unsubscribe": "<https://example.com/api/mail/stop?t=1>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" };
    expect(await sendMail(db, { to: "a@example.com", subject: "S", text: "T", headers }, { share: "offer" })).toEqual({ ok: true });
    const [, init] = fetched.mock.calls[0] as unknown as [string, { body: string }];
    expect(JSON.parse(init.body).headers).toEqual(headers);
  });
});
