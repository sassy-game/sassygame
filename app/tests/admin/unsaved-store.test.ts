import { describe, expect, test } from "vitest";
import { dropUnsaved, keepUnsaved, readUnsaved, signature } from "@/components/admin/unsaved-store";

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
