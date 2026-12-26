import { beforeAll, expect, test } from "vitest";
import { readCheckout } from "@/app/[locale]/checkout/read-form";
import type { Db } from "@/db/client";
import { createGiftCard } from "@/domain/gift-cards";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCode } from "./fixtures";

let db: Db;
let item: { priceCents: number; packIds: string[]; userId: string };
let card: string;
beforeAll(async () => {
  db = await makeTestDb();
  const [user, pack] = [await makeUser(db), await makePack(db, { priceCents: 1000 })];
  item = { priceCents: 1000, packIds: [pack.id], userId: user.id };
  await makeCode(db, { code: "KYMME", percentOff: 10 });
  card = (await createGiftCard(db, { amountCents: 600, recipientEmail: "a@example.com", senderName: "Mark", message: null, sendAt: null, locale: "et", orderId: null })).code;
});

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.set(k, v);
  return fd;
};
const read = (fields: Record<string, string>, codes = true) => readCheckout(db, item, form(fields), { codes });

test("one field takes either; both can count together", async () => {
  expect(await read({ intent: "check", typed: "kymme" })).toMatchObject({ code: "KYMME", card: null, toPayCents: 900, error: null, typed: "" });
  expect(await read({ intent: "check", typed: card.toLowerCase(), code: "KYMME" })).toMatchObject({ code: "KYMME", card: { code: card, leftCents: 0 }, discountCents: 100, giftCardCents: 600, toPayCents: 300, error: null });
});

test("what does not work says so and takes nothing away", async () => {
  expect(await read({ intent: "check", typed: "EIOLE", card })).toMatchObject({ card: { code: card }, code: null, toPayCents: 400, typed: "EIOLE", error: "unknown" });
  expect(await read({ intent: "check", typed: "SG-7777-7777", code: "KYMME" })).toMatchObject({ code: "KYMME", toPayCents: 900, error: "giftUnknown" });
});

test("either can be taken off again", async () => {
  expect(await read({ intent: "dropCode", code: "KYMME", card })).toMatchObject({ code: null, card: { code: card }, toPayCents: 400 });
  expect(await read({ intent: "dropCard", code: "KYMME", card })).toMatchObject({ code: "KYMME", card: null, toPayCents: 900 });
});

test("the bundle takes gift cards and no discount codes, not even one sent along by hand", async () => {
  expect(await read({ intent: "check", typed: "KYMME" }, false)).toMatchObject({ code: null, toPayCents: 1000, error: "giftOnly" });
  expect(await read({ intent: "pay", code: "KYMME" }, false)).toMatchObject({ code: null, toPayCents: 1000, error: null });
  expect(await read({ intent: "check", typed: card }, false)).toMatchObject({ card: { code: card }, toPayCents: 400, error: null });
});
