import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { activeCreatorId, attributedCreatorId, creatorForOrder, isCreatorSlug } from "@/domain/attribution";
import { placeOrder } from "@/domain/orders";
import { makePack, makeTestDb, makeUser } from "../helpers/db";
import { makeCode, makeCreator } from "./fixtures";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

describe("attribution precedence", () => {
  test("the code's creator, else the link's creator, else nobody", () => {
    expect(attributedCreatorId({ codeCreatorId: "code", refCreatorId: "ref" })).toBe("code");
    expect(attributedCreatorId({ codeCreatorId: null, refCreatorId: "ref" })).toBe("ref");
    expect(attributedCreatorId({ codeCreatorId: "code", refCreatorId: null })).toBe("code");
    expect(attributedCreatorId({})).toBeNull();
  });

  test("only an active creator's link counts", async () => {
    const live = await makeCreator(db);
    const gone = await makeCreator(db, { active: false });
    expect(await activeCreatorId(db, live.slug)).toBe(live.id);
    expect(await activeCreatorId(db, gone.slug)).toBeNull();
    expect(await activeCreatorId(db, "nobody-here")).toBeNull();
    expect(await activeCreatorId(db, "../etc")).toBeNull();
    expect(isCreatorSlug("Demo")).toBe(false);
    expect(await creatorForOrder(db, { refSlug: gone.slug })).toBeNull();
  });

  test("orders carry the creator by the same precedence", async () => {
    const viaLink = await makeCreator(db);
    const viaCode = await makeCreator(db);
    const code = await makeCode(db, { creatorId: viaCode.id });
    const plainCode = await makeCode(db);
    const pack = await makePack(db, { priceCents: 1000 });
    const place = async (codeInput: string | undefined, refSlug: string | null) => {
      const r = await placeOrder(db, { user: await makeUser(db), pack, codeInput, refSlug, provider: "mock", locale: "et", prefix: "SG-" });
      if (r.kind !== "pending") throw new Error(r.kind);
      return r.order.creatorId;
    };
    expect(await place(code.code, viaLink.slug)).toBe(viaCode.id);
    expect(await place(plainCode.code, viaLink.slug)).toBe(viaLink.id);
    expect(await place(undefined, viaLink.slug)).toBe(viaLink.id);
    expect(await place(undefined, null)).toBeNull();
  });
});
