import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { mailLog, orders, withdrawals } from "@/db/schema";
import { parseMailSettings } from "@/domain/mails";
import { markPaid, placeGiftCardOrder } from "@/domain/orders";
import { recordWithdrawal } from "@/domain/withdrawals";
import { LOCALES } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { mailLimit, type Mail, type MailOptions, type MailResult } from "@/server/mail";
import { giftBoughtLetter, orderLetter, presentBoughtLetter, withdrawalLetter, withdrawalNext } from "@/server/mails/letters";
import { sendMissedWithdrawalMails, sendWithdrawalMail } from "@/server/mails/send";
import { makeTestDb, makeUser, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});
beforeEach(async () => {
  await db.delete(mailLog);
  await db.delete(withdrawals);
});

const ctx = { settings: parseMailSettings(null, null), site: "https://s.example" };
const createdAt = new Date("2026-12-30T12:32:00Z");
const w = { name: "Mari Näide", contract: "SG-48210377", email: "mari@example.com", createdAt };
/** As a reader sees it: without the blanks that only keep words together or apart. */
const plain = (s: string) => s.replace(/\u200b/g, "").replace(/\u00a0/g, " ");

describe("the law's own words (VÕS § 56⁴)", () => {
  test("the function and its button are named exactly so, and the same everywhere", () => {
    const et = getDict("et");
    expect(et.withdraw.title).toBe("Taganen lepingust");
    expect(et.withdraw.confirm).toBe("Kinnitan taganemise");
    for (const l of LOCALES) expect(getDict(l).common.footer.withdraw).toBe(getDict(l).withdraw.title);
  });
});

describe("the confirmation letter", () => {
  test("repeats the statement, with the date and time it was sent, in Estonian time", () => {
    const text = plain(withdrawalLetter(ctx, "et", w).text);
    for (const s of ["Avaldus: Taganen lepingust", "Nimi: Mari Näide", "Tellimus: SG-48210377", "E-post: mari@example.com", "Saadetud: 30. detsember 2026 kell 14.32"]) expect(text).toContain(s);
    expect(text).toContain("hiljemalt 13. jaanuaril 2027");
  });

  test("in English and Russian too", () => {
    expect(plain(withdrawalLetter(ctx, "en", w).text)).toContain("Sent: 30 December 2026 at 14:32");
    expect(plain(withdrawalNext("en", w))).toContain("by 13 January 2027");
    expect(plain(withdrawalLetter(ctx, "ru", w).text)).toMatch(/Отправлено: 30 декабря 2026 г\. в 14:32/);
    expect(plain(withdrawalNext("ru", w))).toMatch(/не позднее 13 января 2027 г\. тем же/);
  });

  test("what a stranger typed becomes neither markup nor a link", () => {
    const { html, text } = withdrawalLetter(ctx, "et", { ...w, name: `<a href="https://bad.example">x</a>`, contract: "Vaata https://bad.example/x ja bad.example" });
    expect(html).not.toContain("<a href=\"https://bad");
    for (const s of [html, text]) expect(s).not.toContain("bad.example");
    expect(plain(text)).toContain("Vaata https://bad.example/x ja bad.example");
  });
});

describe("the purchase letters", () => {
  const order = { reference: "SG-48210377", priceCents: 2500, discountCents: 0, discountCode: null, giftCardCents: 0, amountCents: 2500, paidAt: new Date("2026-12-29T10:00:00Z"), createdAt, immediateAccessAt: null };
  const words = { recipientEmail: "friend@example.com", senderName: "Mark", message: null, sendAt: null, expiresAt: new Date("2027-12-29T10:00:00Z") };
  const pack = { slug: "after", kind: "questions" as const, title: tx("Pärast pimedat"), coverKey: null };

  test("a gift card's and a present's say until when, and lead to the page with the order's number", () => {
    const card = giftBoughtLetter(ctx, "et", { order, card: { ...words, code: "SG-AAAA-CCCC", amountCents: 2500 } });
    const present = presentBoughtLetter(ctx, "et", { order, present: { ...words, token: "T" }, packs: [pack], bundleTitle: null });
    for (const { html, text } of [card, present]) {
      expect(plain(text)).toContain("Ostust saad taganeda 14 päeva jooksul, kuni 12. jaanuarini 2027.");
      expect(text).toContain("Taganen lepingust: https://s.example/et/withdraw?ref=SG-48210377");
      expect(html).toContain(`href="https://s.example/et/withdraw?ref=SG-48210377"`);
      expect(text).toContain("https://s.example/et/legal/refunds");
    }
  });

  test("a pack's has the link too, and no fourteen days it does not have", () => {
    const { text } = orderLetter(ctx, "et", { order: { ...order, immediateAccessAt: createdAt }, packs: [pack], bundleTitle: null });
    expect(text).toContain("https://s.example/et/withdraw?ref=SG-48210377");
    expect(plain(text)).not.toContain("saad taganeda");
  });
});

describe("sending it", () => {
  function post(answer: MailResult = { ok: true }) {
    const sent: { mail: Mail; opts?: MailOptions }[] = [];
    return {
      sent,
      send: async (_db: unknown, mail: Mail, opts?: MailOptions) => {
        sent.push({ mail, opts });
        return answer;
      },
    };
  }
  const record = async (contract = "kinkekaart", email = "mari@example.com") => (await recordWithdrawal(db, { name: "Mari", contract, email }, { locale: "et", prefix: "SG-" })).withdrawal;
  const read = async (id: string) => (await db.select().from(withdrawals).where(eq(withdrawals.id, id)))[0];

  test("once, to the address given; the moment is kept", async () => {
    const p = post();
    const { id } = await record();
    expect(await sendWithdrawalMail(db, id, p.send)).toBe("sent");
    expect(await sendWithdrawalMail(db, id, p.send)).toBe("already");
    expect(p.sent.map((s) => s.mail.to)).toEqual(["mari@example.com"]);
    expect((await read(id)).confirmedAt).not.toBeNull();
  });

  test("only the order's own address takes a purchase letter's share of the day", async () => {
    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { user, gift: { amountCents: 2500, recipientEmail: "f@example.com", senderName: "M", message: null, sendAt: null }, provider: "mock", locale: "et", prefix: "SG-" });
    await markPaid(db, order.reference, { amountCents: order.amountCents, currency: "EUR" });
    const p = post();
    await sendWithdrawalMail(db, (await record(order.reference, user.email)).id, p.send);
    await sendWithdrawalMail(db, (await record(order.reference, "other@example.com")).id, p.send);
    expect(p.sent.map((s) => s.opts?.share)).toEqual([undefined, "withdrawal"]);
    // which stops well before the sign-in letters do
    expect(mailLimit("withdrawal")).toBeLessThan(mailLimit("login"));
    expect((await db.select().from(orders).where(eq(orders.id, order.id)))[0].status).toBe("paid");
  });

  test("an address gets a few a day, in the morning run too, and strangers never use up a buyer's own", async () => {
    const user = await makeUser(db);
    const order = await placeGiftCardOrder(db, { user, gift: { amountCents: 2500, recipientEmail: "f@example.com", senderName: "M", message: null, sendAt: null }, provider: "mock", locale: "et", prefix: "SG-" });
    const p = post();
    const send = async (contract: string) => sendWithdrawalMail(db, (await record(contract, user.email)).id, p.send);
    // an order nobody paid for makes no buyer
    expect(await send(order.reference)).toBe("sent");
    expect(p.sent[0].opts?.share).toBe("withdrawal");
    for (let i = 0; i < 4; i++) expect(await send(`ost ${i}`)).toBe("sent");
    expect(await send("ost 5")).toBe("held");
    await markPaid(db, order.reference, { amountCents: 2500, currency: "EUR" });
    for (let i = 0; i < 5; i++) expect(await send(`${order.reference} ${"x".repeat(i + 1)}`)).toBe("sent");
    expect(p.sent.at(-1)!.opts?.share).toBeUndefined();
    expect(await send(`${order.reference} veel`)).toBe("held");
    expect(await sendMissedWithdrawalMails(db, p.send)).toBe(0);
  });

  test("a flood to one address holds up nobody else's in the morning", async () => {
    for (let i = 0; i < 60; i++) await record(`ost ${i}`, "flood@example.com");
    const other = await record("minu ost", "other@example.com");
    const p = post();
    expect(await sendMissedWithdrawalMails(db, p.send)).toBe(6);
    expect(p.sent.map((s) => s.mail.to)).toContain(other.email);
  });

  test("letters that must wait take nobody's place in the morning", async () => {
    const p = post();
    // eleven addresses that have had their five today, each with five more waiting
    for (let a = 0; a < 11; a++) for (let i = 0; i < 10; i++) {
      const { id } = await record(`ost ${i}`, `full${a}@example.com`);
      if (i < 5) expect(await sendWithdrawalMail(db, id, p.send)).toBe("sent");
    }
    const other = await record("minu ost", "last@example.com");
    p.sent.length = 0;
    expect(await sendMissedWithdrawalMails(db, p.send)).toBe(1);
    expect(p.sent[0].mail.to).toBe(other.email);
  });

  test("one that did not go out goes with the morning run, and then no more", async () => {
    const { id } = await record();
    expect(await sendWithdrawalMail(db, id, post({ ok: false, reason: "failed" }).send)).toBe("failed");
    const held = await record("teine", "held@example.com");
    expect(await sendWithdrawalMail(db, held.id, post({ ok: false, reason: "daily_cap" }).send)).toBe("held");
    expect((await read(id)).confirmedAt).toBeNull();
    const p = post();
    expect(await sendMissedWithdrawalMails(db, p.send)).toBe(2);
    expect(await sendMissedWithdrawalMails(db, p.send)).toBe(0);
    expect((await read(id)).confirmedAt).not.toBeNull();
  });
});
