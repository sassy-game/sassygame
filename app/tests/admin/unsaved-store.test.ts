import { describe, expect, test } from "vitest";
import { dropUnsaved, keepUnsaved, mergeEntries, readUnsaved, sameEntries, signature } from "@/components/admin/unsaved-store";
import { keptBlocks } from "@/domain/campaign-blocks";

const memory = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m };
};
const DAY = 86_400_000;

describe("changes kept on the device", () => {
  test("kept, read back by the same form, dropped after a save", () => {
    const store = memory();
    const sig = signature(["title.et", "title.en", "slug", "title.et"]);
    expect(sig).toBe("slug,title.en,title.et");
    keepUnsaved("/admin/packs/1|0", { at: 1000, sig, entries: [["title.et", "Uus"], ["slug", "uus"]] }, store);
    expect(readUnsaved("/admin/packs/1|0", sig, 2000, store)?.entries).toEqual([["title.et", "Uus"], ["slug", "uus"]]);
    dropUnsaved("/admin/packs/1|0", store);
    expect(readUnsaved("/admin/packs/1|0", sig, 2000, store)).toBeNull();
  });

  test("a form with other fields is not offered them, and they stay", () => {
    const store = memory();
    keepUnsaved("k", { at: 0, sig: "a,b", entries: [["a", "1"]] }, store);
    expect(readUnsaved("k", "a,b,c", 10, store)).toBeNull();
    expect(store.m.size).toBe(1);
  });

  test("older than two weeks or broken: forgotten", () => {
    const store = memory();
    keepUnsaved("old", { at: 0, sig: "a", entries: [["a", "1"]] }, store);
    expect(readUnsaved("old", "a", 15 * DAY, store)).toBeNull();
    expect(store.m.size).toBe(0);
    store.setItem("sg-admin-unsaved:bad", "{not json");
    expect(readUnsaved("bad", "a", 0, store)).toBeNull();
    store.setItem("sg-admin-unsaved:shape", JSON.stringify({ at: 0, sig: "a", entries: [["a", 1]] }));
    expect(readUnsaved("shape", "a", 0, store)).toBeNull();
    expect(store.m.size).toBe(0);
  });

  test("a full or switched-off storage is not an error", () => {
    const full = { getItem: () => null, setItem: () => { throw new Error("QuotaExceededError"); }, removeItem: () => {} };
    expect(() => keepUnsaved("k", { at: 0, sig: "", entries: [] }, full)).not.toThrow();
    expect(readUnsaved("k", "", 0, null)).toBeNull();
  });
});

describe("an earlier draft still on offer", () => {
  const older: [string, string][] = [["title.et", "vana"], ["title.en", "old"], ["tags[]", "1"], ["tags[]", "2"]];

  test("what is typed meanwhile is kept with it, field by field", () => {
    const now: [string, string][] = [["title.et", "uus"], ["title.en", ""], ["tags[]", "3"], ["slug", "uus"]];
    expect(mergeEntries(older, now, new Set(["title.et"]))).toEqual([["title.en", "old"], ["tags[]", "1"], ["tags[]", "2"], ["title.et", "uus"], ["slug", "uus"]]);
  });

  test("not offered when the form already says the same", () => {
    expect(sameEntries(older, [older[2], older[0], older[3], older[1]])).toBe(true);
    // the order within one name is part of what it says
    expect(sameEntries(older, [older[3], older[0], older[2], older[1]])).toBe(false);
    expect(sameEntries(older, older.slice(1))).toBe(false);
  });
});

test("a letter's parts as its kept fields list them", () => {
  const entries: [string, string][] = [
    ["order[]", "a2"], ["order[]", "a1"], ["order[]", "x y"], ["order[]", "a3"],
    ["b.a1.is", "heading"], ["b.a1.text.et", "Tere"], ["b.a1.text.en", ""],
    ["b.a2.is", "packs"], ["b.a2.packIds[]", "p1"], ["b.a2.packIds[]", "p2"],
    ["b.a3.is", "button"], ["b.a3.label.et", "Vaata"], ["b.a3.to", "nowhere"],
  ];
  expect(keptBlocks(entries)).toEqual([
    { id: "a2", is: "packs", packIds: ["p1", "p2"] },
    { id: "a1", is: "heading", text: { et: "Tere", en: "", ru: "" } },
    { id: "a3", is: "button", label: { et: "Vaata", en: "", ru: "" }, to: "store" },
  ]);
});
