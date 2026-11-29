import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { codeState, createQuickCode, getCode, listCodes, parseCode, saveCode, setCodeActive } from "@/domain/admin/codes";
import { listCreators } from "@/domain/admin/creators";
import { makePack, makeTestDb } from "../helpers/db";
import { makeCreator, makeOrder } from "./helpers";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const form = (over: Record<string, unknown> = {}) => ({ code: "maria10", percentOff: "10", amountOff: "", creatorId: "", active: "on", startsAt: "", endsAt: "", maxUses: "", note: "", ...over });

describe("discount code validation", () => {
  test("the code is trimmed and uppercased; percent off is kept", () => {
    const r = parseCode(form({ code: "  maria-10 " }));
    expect(r).toMatchObject({ ok: true, value: { code: "MARIA-10", percentOff: 10, amountOffCents: null, active: true, creatorId: null, maxUses: null } });
  });

  test("exactly one of percent or euros", () => {
    expect(parseCode(form({ percentOff: "", amountOff: "" }))).toMatchObject({ ok: false, errors: { percentOff: expect.any(String) } });
    expect(parseCode(form({ percentOff: "10", amountOff: "2" }))).toMatchObject({ ok: false, errors: { amountOff: expect.any(String) } });
    expect(parseCode(form({ percentOff: "", amountOff: "2,50" }))).toMatchObject({ ok: true, value: { percentOff: null, amountOffCents: 250 } });
  });

  test("bounds: 1–100 %, more than 0 €, a sensible code, end not before start", () => {
    expect(parseCode(form({ percentOff: "0" })).ok).toBe(false);
    expect(parseCode(form({ percentOff: "101" })).ok).toBe(false);
    expect(parseCode(form({ percentOff: "12.5" })).ok).toBe(false);
    expect(parseCode(form({ percentOff: "", amountOff: "0" })).ok).toBe(false);
    expect(parseCode(form({ percentOff: "", amountOff: "abc" })).ok).toBe(false);
    expect(parseCode(form({ code: "ab" })).ok).toBe(false);
    expect(parseCode(form({ code: "two words" })).ok).toBe(false);
    expect(parseCode(form({ maxUses: "0" })).ok).toBe(false);
    expect(parseCode(form({ startsAt: "2026-12-10", endsAt: "2026-12-01" }))).toMatchObject({ ok: false, errors: { endsAt: expect.any(String) } });
    expect(parseCode(form({ startsAt: "2026-02-30" })).ok).toBe(false);
  });

  test("dates are Tallinn days: start at midnight, end at the last moment of the day", () => {
    const r = parseCode(form({ startsAt: "2026-12-01", endsAt: "2026-12-31" }));
    expect(r.ok && r.value.startsAt?.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(r.ok && r.value.endsAt?.toISOString()).toBe("2026-12-31T21:59:59.999Z");
    const summer = parseCode(form({ startsAt: "2026-07-01" }));
    expect(summer.ok && summer.value.startsAt?.toISOString()).toBe("2026-06-30T21:00:00.000Z");
  });
});

describe("saving codes", () => {
  test("a code is unique whatever case it was typed in, and the database check agrees with the form", async () => {
    const first = parseCode(form({ code: "UNIQ1" }));
    if (!first.ok) throw new Error("form");
    expect(await saveCode(db, null, first.value)).toMatchObject({ ok: true });
    const again = parseCode(form({ code: "uniq1", percentOff: "", amountOff: "1" }));
    if (!again.ok) throw new Error("form");
    expect(await saveCode(db, null, again.value)).toMatchObject({ ok: false, errors: { code: expect.any(String) } });
  });

  test("an unknown creator is refused; uses count paid orders only", async () => {
    const parsed = parseCode(form({ code: "USES1", creatorId: "00000000-0000-4000-8000-000000000000" }));
    if (!parsed.ok) throw new Error("form");
    expect(await saveCode(db, null, parsed.value)).toMatchObject({ ok: false, errors: { creatorId: expect.any(String) } });

    const creator = await makeCreator(db);
    const ok = parseCode(form({ code: "USES1", creatorId: creator.id }));
    if (!ok.ok) throw new Error("form");
    const saved = await saveCode(db, null, ok.value);
    if (!saved.ok) throw new Error("save");
    const pack = await makePack(db);
    await makeOrder(db, { packId: pack.id, discountCodeId: saved.value.id, discountCode: "USES1" });
    await makeOrder(db, { packId: pack.id, discountCodeId: saved.value.id, discountCode: "USES1" });
    await makeOrder(db, { packId: pack.id, discountCodeId: saved.value.id, discountCode: "USES1", status: "pending" });
    await makeOrder(db, { packId: pack.id, discountCodeId: saved.value.id, discountCode: "USES1", status: "refunded" });
    expect((await getCode(db, saved.value.id))?.uses).toBe(2);
    const listed = (await listCodes(db)).find((c) => c.code.id === saved.value.id);
    expect(listed).toMatchObject({ uses: 2, creatorName: creator.name });
    const second = parseCode(form({ code: "ABC2", creatorId: creator.id }));
    if (!second.ok) throw new Error("form");
    expect(await saveCode(db, null, second.value)).toMatchObject({ ok: true });
    expect((await listCreators(db)).find((c) => c.creator.id === creator.id)?.codes).toEqual(["ABC2", "USES1"]);
  });

  test("switching a code from percent to euros clears the other value", async () => {
    const p = parseCode(form({ code: "SWITCH" }));
    if (!p.ok) throw new Error("form");
    const saved = await saveCode(db, null, p.value);
    if (!saved.ok) throw new Error("save");
    const e = parseCode(form({ code: "SWITCH", percentOff: "", amountOff: "3" }));
    if (!e.ok) throw new Error("form");
    expect(await saveCode(db, saved.value.id, e.value)).toMatchObject({ ok: true });
    expect((await getCode(db, saved.value.id))?.code).toMatchObject({ percentOff: null, amountOffCents: 300 });
  });
});

describe("the codes list", () => {
  const now = new Date("2026-11-29T12:00:00Z");
  const c = (over: Partial<{ active: boolean; startsAt: Date | null; endsAt: Date | null; maxUses: number | null }> = {}) => ({
    active: true,
    startsAt: null,
    endsAt: null,
    maxUses: null,
    ...over,
  });

  test("the computed status: switched off first, then the dates, then the uses", () => {
    expect(codeState(c(), 0, now)).toBe("live");
    expect(codeState(c({ active: false, endsAt: new Date("2026-01-01") }), 0, now)).toBe("off");
    expect(codeState(c({ endsAt: new Date("2026-11-01"), maxUses: 1 }), 5, now)).toBe("expired");
    expect(codeState(c({ maxUses: 3 }), 3, now)).toBe("full");
    expect(codeState(c({ maxUses: 3 }), 2, now)).toBe("live");
    expect(codeState(c({ startsAt: new Date("2026-12-24") }), 0, now)).toBe("future");
  });

  test("a new code from its text alone: 10 % off and switched off; the same text twice is refused", async () => {
    const r = await createQuickCode(db, " joulud26 ");
    expect(r.ok).toBe(true);
    const row = (await getCode(db, r.ok ? r.value.id : ""))!;
    expect([row.code.code, row.code.percentOff, row.code.amountOffCents, row.code.active]).toEqual(["JOULUD26", 10, null, false]);
    expect(await createQuickCode(db, "JOULUD26")).toMatchObject({ ok: false, errors: { code: expect.any(String) } });
    expect(await createQuickCode(db, "x")).toMatchObject({ ok: false, errors: { code: expect.any(String) } });
  });

  test("the switch turns a code on and off", async () => {
    const r = await createQuickCode(db, "LULITI");
    const id = r.ok ? r.value.id : "";
    expect(await setCodeActive(db, id, true)).toBe(true);
    expect((await getCode(db, id))!.code.active).toBe(true);
    expect(await setCodeActive(db, "00000000-0000-4000-8000-000000000000", true)).toBe(false);
  });
});
