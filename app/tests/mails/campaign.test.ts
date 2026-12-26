import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { campaigns, discountCodes, kvEntries, mailLog, settings, users } from "@/db/schema";
import { formObject } from "@/domain/admin/form";
import type { CampaignBlock } from "@/domain/campaign-blocks";
import { copyCampaign, createCampaign, deleteCampaign, deleteUntouchedCampaigns, getCampaign, listCampaigns, parseCampaign, saveCampaign, stopCampaign } from "@/domain/campaigns";
import { setOffers } from "@/domain/offers";
import type { Mail, MailOptions, MailResult } from "@/server/mail";
import { campaignChecks, campaignSample, sendCampaigns, startCampaign } from "@/server/mails/campaign";
import { makePack, makeTestDb, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});
beforeEach(async () => {
  for (const t of [kvEntries, mailLog, campaigns, discountCodes, settings, users]) await db.delete(t);
});

/** Saturday 26 December 2026, 12:00 in Tallinn. */
const NOW = new Date("2026-12-26T10:00:00Z");
/** The morning run `days` days later. */
const morning = (days: number) => new Date(Date.UTC(2026, 11, 26 + days, 6, 30));

let n = 0;
async function reader({ offers = "2026-12-01T10:00:00Z" as string | null, locale = "et" } = {}) {
  const [row] = await db
    .insert(users)
    .values({ email: `campaign${++n}@example.com`, locale, offersConsentAt: offers ? new Date(offers) : null })
    .returning();
  return row;
}
const readers = async (count: number) => {
  const all = [];
  for (let i = 0; i < count; i++) all.push(await reader({ offers: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
  return all;
};

const TEXTS: CampaignBlock[] = [
  { id: "h", is: "heading", text: tx("Üks õhtu ainult teile", "One evening for two", "Вечер на двоих") },
  { id: "t", is: "text", text: tx("Kõik mängud on soodsamad.", "Every game costs less.", "Все игры дешевле.") },
];
async function letter(blocks: CampaignBlock[] = TEXTS, over: Partial<typeof campaigns.$inferInsert> = {}) {
  const [row] = await db
    .insert(campaigns)
    .values({ subject: tx("Midagi teile kahele", "Something for two", "Для двоих"), blocks, ...over })
    .returning();
  return row;
}

/** A post office that takes `room` letters a day and then answers that the day is full. */
function post(room = Infinity, answer: MailResult = { ok: true }) {
  const sent: { mail: Mail; opts?: MailOptions }[] = [];
  const send = async (_db: unknown, mail: Mail, opts?: MailOptions): Promise<MailResult> => (sent.length >= room ? { ok: false, reason: "daily_cap" } : (sent.push({ mail, opts }), answer));
  return { sent, send };
}
const go = async (id: string, room?: number, answer?: MailResult) => {
  const started = await startCampaign(db, id, NOW, true);
  const p = post(room, answer);
  return { started, out: await sendCampaigns(db, p.send, NOW), sent: p.sent };
};
const run = async (now: Date, room?: number, answer?: MailResult) => {
  const p = post(room, answer);
  return { out: await sendCampaigns(db, p.send, now), sent: p.sent };
};

const form = (entries: [string, string][]) => {
  const fd = new FormData();
  for (const [k, v] of entries) fd.append(k, v);
  return formObject(fd);
};

describe("the editor's form", () => {
  const code = "7b1f3c1e-6d0f-4d7e-9a53-0d3b6f7f1a11";
  const pack = "0c7f0a0e-52b4-4f0b-8f0e-6f5f0f5e2a22";

  test("reads the parts in the order the page shows them, whatever order their fields come in", () => {
    const r = parseCampaign(
      form([
        ["subject.et", " Midagi teile kahele "],
        ["preheader.et", ""],
        ["order[]", "p2"],
        ["order[]", "p1"],
        ["order[]", "p3"],
        ["order[]", "p4"],
        ["order[]", "p5"],
        ["b.p1.is", "text"],
        ["b.p1.text.et", "Tere\n\nKallid"],
        ["b.p2.is", "picture"],
        ["b.p2.photo", "photo:closeness"],
        ["b.p2.to", "none"],
        ["b.p3.is", "packs"],
        ["b.p3.packIds[]", pack],
        ["b.p3.packIds[]", pack],
        ["b.p4.is", "code"],
        ["b.p4.codeId", code],
        ["b.p5.is", "button"],
        ["b.p5.label.et", "Vaata"],
        ["b.p5.to", `pack:${pack}`],
      ]),
    );
    expect(r.ok && r.value.subject).toMatchObject({ et: "Midagi teile kahele" });
    expect(r.ok && r.value.blocks).toMatchObject([
      { id: "p2", is: "picture", photo: "photo:closeness", to: "none" },
      { id: "p1", is: "text", text: { et: "Tere\n\nKallid" } },
      { id: "p3", is: "packs", packIds: [pack] },
      { id: "p4", is: "code", codeId: code },
      { id: "p5", is: "button", label: { et: "Vaata" }, to: `pack:${pack}` },
    ]);
  });

  test("an unfinished part is kept, a wrong value says where it is, and an unknown part is left out", () => {
    const kept = parseCampaign(form([["order[]", "a"], ["b.a.is", "code"], ["b.a.codeId", ""], ["order[]", "b"], ["b.b.is", "script"], ["order[]", "c"]]));
    expect(kept.ok && kept.value.blocks).toEqual([{ id: "a", is: "code", codeId: null }]);
    const wrong = parseCampaign(
      form([
        ["order[]", "a"],
        ["b.a.is", "button"],
        ["b.a.label.et", "x".repeat(41)],
        ["b.a.to", "https://elsewhere.example"],
        ["order[]", "b"],
        ["b.b.is", "picture"],
        ["b.b.photo", "media:../secret"],
        ["b.b.to", "store"],
      ]),
    );
    expect(wrong.ok).toBe(false);
    expect(!wrong.ok && Object.keys(wrong.errors).sort()).toEqual(["b.a.label.et", "b.a.to", "b.b.photo"]);
  });

  test("names that would reach into objects do nothing", () => {
    const r = parseCampaign(form([["order[]", "constructor"], ["order[]", "__proto__"], ["b.__proto__.is", "text"], ["b.__proto__.polluted", "1"]]));
    expect(r.ok && r.value.blocks).toEqual([]);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(({} as Record<string, unknown>).is).toBeUndefined();
  });
});

describe("drafts", () => {
  test("a new one starts with something on the page, saves, and is copied whole", async () => {
    const { id } = await createCampaign(db, NOW);
    expect((await getCampaign(db, id))?.blocks.map((b) => b.is)).toEqual(["picture", "heading", "text", "button"]);
    expect(await saveCampaign(db, id, form([["subject.et", "Uus mäng"], ["order[]", "a"], ["b.a.is", "heading"], ["b.a.text.et", "Tere"]]))).toMatchObject({ ok: true });
    const copy = await copyCampaign(db, id);
    expect(await getCampaign(db, copy!.id)).toMatchObject({ status: "draft", subject: { et: "Uus mäng" }, blocks: [{ id: "a", is: "heading", text: { et: "Tere" } }] });
  });

  test("one opened and never touched goes away after an hour; a saved or a copied one stays", async () => {
    const [empty, saved, fresh] = [await createCampaign(db, NOW), await createCampaign(db, NOW), await createCampaign(db, new Date(NOW.getTime() + 3_000_000))];
    await saveCampaign(db, saved.id, {}, new Date(NOW.getTime() + 1000));
    const copy = await copyCampaign(db, empty.id, NOW);
    await deleteUntouchedCampaigns(db, new Date(NOW.getTime() + 3_700_000));
    expect((await listCampaigns(db)).map((c) => c.id).sort()).toEqual([saved.id, fresh.id, copy!.id].sort());
  });

  test("once sent it is neither changed nor deleted", async () => {
    await reader();
    const c = await letter();
    await go(c.id);
    expect(await saveCampaign(db, c.id, form([["subject.et", "Muu"]]))).toMatchObject({ ok: false });
    expect(await deleteCampaign(db, c.id)).toBe(false);
    expect((await getCampaign(db, c.id))?.subject.et).toBe("Midagi teile kahele");
  });
});

describe("the letter", () => {
  const code = (over: Partial<typeof discountCodes.$inferInsert> = {}) =>
    db.insert(discountCodes).values({ code: `KAHEKESI${++n}`, percentOff: 20, active: true, ...over }).returning().then((r) => r[0]);

  test("has every part in its order, with prices, links and the code's last day", async () => {
    const pack = await makePack(db, { title: tx("Pärast pimedat", "After dark"), priceCents: 690 });
    const c = await code({ endsAt: new Date("2027-02-14T22:00:00Z") });
    const blocks: CampaignBlock[] = [
      { id: "a", is: "picture", photo: "photo:closeness", to: "store" },
      ...TEXTS,
      { id: "c", is: "code", codeId: c.id },
      { id: "p", is: "packs", packIds: [pack.id] },
      { id: "b", is: "button", label: tx("Vali mäng", "Choose a game"), to: `pack:${pack.id}` },
    ];
    const { html, text, subject } = await campaignSample(db, { subject: tx("Midagi teile kahele"), preheader: {}, blocks }, "et", NOW);
    expect(subject).toBe("Midagi teile kahele");
    expect(html).toContain("/mail/top/closeness.jpg");
    expect(html).toMatch(/Kehtib 1[45]\. veebruarini 2027/);
    const at = ["closeness.jpg", "Üks õhtu ainult teile", "Kõik mängud on soodsamad.", c.code, "Pärast pimedat", "Vali mäng"].map((s) => html.indexOf(s));
    expect(at.every((x) => x > 0)).toBe(true);
    expect([...at].sort((x, y) => x - y)).toEqual(at);
    expect(text).toContain("6,90");
    expect(text).toContain(`/et/packs/${pack.slug}`);
    const en = await campaignSample(db, { subject: tx("Midagi", "Something"), preheader: {}, blocks }, "en", NOW);
    expect(en.html).toContain("Choose a game");
    expect(en.html).toContain("Code at checkout");
    expect(en.text).toContain(`/en/packs/${pack.slug}`);
  });

  test("leaves out what is not ready or not for sale, and never shows someone's own code", async () => {
    const [draft, owner] = [await makePack(db, { status: "draft", title: tx("Salajane pakk") }), await reader()];
    const own = await code({ userId: owner.id });
    const { html } = await campaignSample(
      db,
      {
        subject: tx("Tere"),
        preheader: {},
        blocks: [
          { id: "a", is: "heading", text: {} },
          { id: "b", is: "code", codeId: null },
          { id: "c", is: "code", codeId: own.id },
          { id: "d", is: "packs", packIds: [draft.id] },
          { id: "e", is: "button", label: {}, to: "store" },
          { id: "f", is: "button", label: tx("Vaata"), to: `pack:${draft.id}` },
        ],
      },
      "et",
      NOW,
    );
    expect(html).not.toContain("Salajane pakk");
    expect(html).not.toContain(own.code);
    expect(html).not.toContain(draft.slug);
    expect(html).toContain("Vaata");
  });

  test("what she types is text, never markup", async () => {
    const { html } = await campaignSample(db, { subject: tx("Tere"), preheader: {}, blocks: [{ id: "a", is: "text", text: tx("<script>alert(1)</script> & muu") }] }, "et", NOW);
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
  });
});

describe("before it goes", () => {
  test("an empty letter, no readers, or a code that does not work stop it", async () => {
    const [dead] = await db.insert(discountCodes).values({ code: "LABI", percentOff: 10, active: true, endsAt: new Date("2026-12-20T00:00:00Z") }).returning();
    const empty = await campaignChecks(db, { subject: {}, preheader: {}, blocks: [{ id: "c", is: "code", codeId: dead.id }] }, NOW, true);
    expect(empty.problems).toHaveLength(4);
    const c = await letter([]);
    expect(await startCampaign(db, c.id, NOW, true)).toMatchObject({ ok: false });
    expect((await getCampaign(db, c.id))?.status).toBe("draft");
  });

  test("says who gets it, how many go today and when the last ones do", async () => {
    await readers(59);
    await reader({ locale: "ru" });
    await reader({ offers: null });
    const c = { subject: { et: "Tere", en: "Hi" }, preheader: {}, blocks: [TEXTS[0]] };
    // 90 a day: 30 are kept for codes and purchases, 9 for the reminders, so 51 for this
    const all = await campaignChecks(db, c, NOW, true);
    expect(all).toMatchObject({ problems: [], total: 60, by: { et: 59, ru: 1, en: 0 }, today: 51, lastDay: "27. detsembril" });
    expect(all.notes).toEqual([expect.stringContaining("1 inimene loeb vene keeles")]);
    // most of the day is used already: nothing goes today
    await db.insert(kvEntries).values({ key: "mail:2026-12-26", value: "70", expiresAt: new Date("2027-01-10T00:00:00Z") });
    expect(await campaignChecks(db, c, NOW, true)).toMatchObject({ today: 0, lastDay: "28. detsembril" });
  });

  test("a code that ends before the last letters go is pointed out", async () => {
    await readers(60);
    const [code] = await db.insert(discountCodes).values({ code: "LUHIKE", percentOff: 10, active: true, endsAt: new Date("2026-12-27T21:59:00Z") }).returning();
    const c = { subject: tx("Tere"), preheader: {}, blocks: [...TEXTS, { id: "c", is: "code" as const, codeId: code.id }] };
    expect((await campaignChecks(db, c, NOW, true)).notes).toEqual([expect.stringContaining("LUHIKE lõpeb")]);
  });

  test("two taps send it once", async () => {
    await reader();
    const c = await letter();
    expect(await startCampaign(db, c.id, NOW, true)).toMatchObject({ ok: true });
    expect(await startCampaign(db, c.id, NOW, true)).toMatchObject({ ok: false });
  });

  test("a server that cannot send does not start it", async () => {
    await reader();
    const c = await letter();
    expect(await startCampaign(db, c.id, NOW, false)).toMatchObject({ ok: false });
    expect((await getCampaign(db, c.id))?.status).toBe("draft");
  });
});

describe("the sending", () => {
  test("one letter each, in the reader's language, with their own way out", async () => {
    const [et, ru] = [await reader(), await reader({ locale: "ru", offers: "2026-12-02T10:00:00Z" })];
    await reader({ offers: null });
    const c = await letter();
    const { out, sent } = await go(c.id);
    expect(out).toBe(2);
    expect(sent.map((s) => [s.mail.to, s.mail.subject])).toEqual([[et.email, "Midagi teile kahele"], [ru.email, "Для двоих"]]);
    expect(sent[0].mail.text).toContain(`/et/offers?t=${et.mailToken}`);
    expect(sent[1].mail.text).toContain(`/ru/offers?t=${ru.mailToken}`);
    expect(sent[0].mail.text).not.toContain(ru.mailToken);
    expect(sent[0].mail.headers).toMatchObject({ "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect(sent[0].opts).toEqual({ key: `campaign:${c.id}:${et.id}`, share: "campaign" });
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "sent", recipients: 2, sentCount: 2, finishedAt: NOW });
    expect((await run(morning(1))).sent).toHaveLength(0);
  });

  test("what does not fit into the day goes the next mornings, nobody twice", async () => {
    const all = await readers(5);
    const c = await letter();
    const day0 = await go(c.id, 2);
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "sending", sentCount: 2, recipients: 5 });
    const day1 = await run(morning(1), 2);
    const day2 = await run(morning(2), 2);
    expect([day0, day1, day2].flatMap((d) => d.sent.map((s) => s.mail.to))).toEqual(all.map((u) => u.email));
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "sent", sentCount: 5 });
  });

  test("someone who stopped the offers in between gets nothing, and neither does someone who asked later", async () => {
    const [first, second] = await readers(2);
    const c = await letter();
    await go(c.id, 1);
    await setOffers(db, second.mailToken, false);
    await reader({ offers: "2026-12-26T12:00:00Z" });
    expect((await run(morning(1))).sent).toHaveLength(0);
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "sent", sentCount: 1 });
    expect(first.id).not.toBe(second.id);
  });

  test("a failed letter is tried once more the next morning, then let be", async () => {
    await reader();
    const c = await letter();
    const failed: MailResult = { ok: false, reason: "failed" };
    expect((await go(c.id, undefined, failed)).sent).toHaveLength(1);
    expect((await getCampaign(db, c.id))?.status).toBe("sending");
    expect((await run(morning(1), undefined, failed)).sent).toHaveLength(1);
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "sent", sentCount: 0 });
    expect((await run(morning(2))).sent).toHaveLength(0);
  });

  test("stopped by the owner: the rest never go", async () => {
    await readers(3);
    const c = await letter();
    await go(c.id, 1);
    expect(await stopCampaign(db, c.id, NOW)).toBe(true);
    expect((await run(morning(1))).sent).toHaveLength(0);
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "stopped", sentCount: 1 });
    expect(await stopCampaign(db, c.id)).toBe(false);
  });

  test("stopped while a run is under way: the next letter already stays", async () => {
    await readers(3);
    const c = await letter();
    await startCampaign(db, c.id, NOW, true);
    const sent: string[] = [];
    await sendCampaigns(db, async (_db, mail) => (sent.push(mail.to), await stopCampaign(db, c.id, NOW), { ok: true }), NOW);
    expect(sent).toHaveLength(1);
    expect(await getCampaign(db, c.id)).toMatchObject({ status: "stopped", sentCount: 1 });
  });

  test("a run that is out of time leaves the rest for the next one", async () => {
    await readers(2);
    const c = await letter();
    await startCampaign(db, c.id, NOW, true);
    const p = post();
    expect(await sendCampaigns(db, p.send, NOW, -1)).toBe(0);
    expect((await getCampaign(db, c.id))?.status).toBe("sending");
    expect((await run(morning(1))).sent).toHaveLength(2);
  });

  test("two letters on their way: the one sent first goes first", async () => {
    await reader();
    const [a, b] = [await letter(), await letter(TEXTS, { subject: tx("Teine kiri") })];
    await startCampaign(db, b.id, new Date(NOW.getTime() - 60_000), true);
    await startCampaign(db, a.id, NOW, true);
    expect((await run(NOW)).sent.map((s) => s.mail.subject)).toEqual(["Teine kiri", "Midagi teile kahele"]);
    expect(await db.select().from(campaigns).where(eq(campaigns.status, "sent"))).toHaveLength(2);
  });
});
