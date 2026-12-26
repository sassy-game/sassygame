import { existsSync } from "node:fs";
import { beforeAll, describe, expect, test } from "vitest";
import { PHOTOS } from "@/components/photo/photos";
import type { Db } from "@/db/client";
import { mailLog, users } from "@/db/schema";
import { COMPANY_SAMPLE, fillWords, loadMailSettings, MAIL_DEFAULTS, MAIL_KINDS, offerReaders, parseMailSettings, saveCompany, saveMailTexts, sentCounts, TEXT_FIELDS } from "@/domain/mails";
import { LOCALES } from "@/i18n/config";
import { letterHtml, letterText, type LetterView } from "@/server/mails/layout";
import { loginLetter } from "@/server/mails/letters";
import { sampleLetter } from "@/server/mails/sample";
import { makePack, makeTestDb, makeUser, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
  await makePack(db, { slug: "after", title: tx("Pärast pimedat"), priceCents: 690, position: 1 });
  await makePack(db, { slug: "dare", title: tx("Julge veidi"), world: "games", kind: "challenge", priceCents: 590, position: 2 });
  await makePack(db, { slug: "room", title: tx("Starter"), world: "room", kind: "scenarios", priceCents: 990, position: 3 });
});

describe("the layout", () => {
  const nasty = `<img src=x onerror=alert(1)>"&'`;
  const view: LetterView = {
    locale: "et",
    subject: nasty,
    preheader: nasty,
    site: "https://s.example",
    parts: [
      { is: "heading", text: nasty },
      { is: "text", text: `${nasty}\n\nteine`, strong: nasty },
      { is: "code", code: nasty, label: nasty, note: nasty },
      { is: "button", label: nasty, href: `https://s.example/?a=1&b="2"` },
      { is: "rows", rows: [{ label: nasty, value: nasty }] },
      { is: "fine", text: nasty, link: { label: nasty, href: "https://s.example/x" } },
      { is: "tiles", tiles: [{ photo: "https://s.example/a.jpg", title: nasty, sub: nasty, href: "https://s.example/y" }] },
      { is: "card", photo: "https://s.example/a.jpg", title: nasty },
    ],
    footer: { why: nasty, company: nasty, questions: { label: nasty, email: "abi@example.com" }, adults: "18+", stop: { label: nasty, href: "https://s.example/stop" } },
  };

  test("nothing typed becomes markup", () => {
    const html = letterHtml(view);
    expect(html).not.toContain("<img src=x");
    expect(html).toContain("&lt;img src=x");
    expect(html).toContain("?a=1&amp;b=&quot;2&quot;");
  });

  test("the plain text says the same, with every address written out", () => {
    const text = letterText(view);
    for (const s of ["teine", `https://s.example/?a=1&b="2"`, "https://s.example/x", "https://s.example/y", "https://s.example/stop", "abi@example.com"]) expect(text).toContain(s);
  });

  test("fonts and pictures come from the site itself, from nowhere else", () => {
    const html = letterHtml({ ...view, parts: [] });
    const from = [...html.matchAll(/https?:\/\/([^/"')\s]+)/g)].map((m) => m[1]);
    expect(new Set(from)).toEqual(new Set(["s.example"]));
  });
});

test("there is a letter picture of every photo, and the logo", () => {
  for (const name of PHOTOS) for (const shape of ["top", "card"]) expect(existsSync(`public/mail/${shape}/${name}.jpg`), `${shape}/${name}`).toBe(true);
  expect(existsSync("public/mail/logo.png")).toBe(true);
});

describe("the words", () => {
  test("every letter has every word in every language", () => {
    for (const kind of MAIL_KINDS) for (const f of TEXT_FIELDS) for (const l of LOCALES) expect(MAIL_DEFAULTS[kind][f][l], `${kind}.${f}.${l}`).toBeTruthy();
  });

  test("words in brackets are filled, unknown ones left out", () => {
    expect(fillWords("Kood {kood}{muu}!", { kood: "12" })).toBe("Kood 12!");
  });

  test("only what differs from the default is kept; an emptied field goes back to it", async () => {
    const typed = { ...MAIL_DEFAULTS.order, heading: { et: "Sinu oma", en: MAIL_DEFAULTS.order.heading.en, ru: "" } };
    expect((await saveMailTexts(db, "order", typed)).ok).toBe(true);
    let s = await loadMailSettings(db);
    expect(s.texts.order.heading).toEqual({ ...MAIL_DEFAULTS.order.heading, et: "Sinu oma" });
    expect(s.texts.login).toEqual(MAIL_DEFAULTS.login);
    await saveMailTexts(db, "order", { ...typed, heading: { et: "" } });
    s = await loadMailSettings(db);
    expect(s.texts.order).toEqual(MAIL_DEFAULTS.order);
  });

  test("a word the shop does not know is refused under its own field", async () => {
    const r = await saveMailTexts(db, "login", { ...MAIL_DEFAULTS.login, text: { et: "Tere {nimi}" } });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.errors["text.et"]).toContain("{nimi}");
  });

  test("broken stored words fall back to the defaults", () => {
    const s = parseMailSettings({ login: { subject: 5 }, order: "x" }, { name: 1 });
    expect(s.texts.login).toEqual(MAIL_DEFAULTS.login);
    expect(s.company).toEqual(COMPANY_SAMPLE);
  });
});

describe("the company", () => {
  test("an example until it has a name; the answer address counts by itself", async () => {
    expect((await saveCompany(db, { name: "", regCode: "", email: "abi@example.com" })).ok).toBe(true);
    const { company } = await loadMailSettings(db);
    expect(company).toEqual({ ...COMPANY_SAMPLE, email: "abi@example.com" });
    const letter = loginLetter({ settings: await loadMailSettings(db), site: "https://s.example" }, "et", { code: "123456", link: "https://s.example/l" });
    expect(letter.text).toContain("Küsimused: abi@example.com");
  });

  test("a wrong address is refused", async () => {
    const r = await saveCompany(db, { name: "X", regCode: "1", email: "nope" });
    expect(r).toEqual({ ok: false, errors: { email: "See ei ole e-posti aadress." } });
  });
});

test("the admin's sample of each letter uses the words as typed and the store's own packs", async () => {
  for (const kind of MAIL_KINDS) for (const l of LOCALES) expect((await sampleLetter(db, kind, l)).html).toContain("<!doctype html>");
  const typed = { ...MAIL_DEFAULTS.order, heading: { et: "Proovipealkiri" } };
  const letter = await sampleLetter(db, "order", "et", typed);
  expect(letter.html).toContain("Proovipealkiri");
  expect(letter.text).toContain("Pärast pimedat");
  const three = await sampleLetter(db, "bundle", "et");
  for (const t of ["Pärast pimedat", "Julge veidi", "Starter"]) expect(three.text).toContain(t);
});

test("the admin's figures", async () => {
  const [a, b] = [await makeUser(db), await makeUser(db)];
  await makeUser(db);
  await db.update(users).set({ offersConsentAt: new Date() });
  await db.insert(mailLog).values([
    { key: "1", kind: "order", status: "sent", sentAt: new Date() },
    { key: "2", kind: "order", status: "sent", sentAt: new Date(Date.now() - 40 * 86_400_000) },
    { key: "3", kind: "order", status: "failed" },
  ]);
  expect((await sentCounts(db)).get("order")).toBe(1);
  const r = await offerReaders(db);
  expect(r.total).toBe(3);
  expect(r.by).toEqual({ et: 3, en: 0, ru: 0 });
  expect(a.id).not.toBe(b.id);
});
