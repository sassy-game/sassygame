import { describe, expect, test } from "vitest";
import { inView, levelsOf, matchesStore, storeFiltersOf, storeHref } from "@/lib/store-filters";

describe("the store's address", () => {
  test("no world: the store front; a world or all: that shelf", () => {
    expect(storeFiltersOf({})).toEqual({ view: undefined, free: undefined, level: undefined });
    expect(storeFiltersOf({ world: "games" }).view).toBe("games");
    expect(storeFiltersOf({ world: "all" }).view).toBe("all");
    expect(storeFiltersOf({ world: "nope" }).view).toBeUndefined();
  });

  test("one spice step; an old link with several keeps the first, nonsense is ignored", () => {
    expect(storeFiltersOf({ world: "all", intensity: "2" }).level).toBe(2);
    expect(storeFiltersOf({ world: "all", intensity: "3,1" }).level).toBe(3);
    expect(storeFiltersOf({ world: "all", intensity: "9" }).level).toBeUndefined();
    expect(storeFiltersOf({ world: "all", intensity: "x" }).level).toBeUndefined();
    expect(storeFiltersOf({ price: "free" }).free).toBe(true);
    expect(storeFiltersOf({ price: ["free", "paid"] }).free).toBe(true);
  });

  test("links keep the other choices and drop what is cleared", () => {
    const f = { view: "games" as const, free: true, level: 2 };
    expect(storeHref("et", f)).toBe("/et/store?world=games&price=free&intensity=2");
    expect(storeHref("en", f, { level: undefined })).toBe("/en/store?world=games&price=free");
    expect(storeHref("ru", { view: "all" }, { level: 4 })).toBe("/ru/store?world=all&intensity=4");
    expect(storeHref("et", {})).toBe("/et/store");
  });
});

describe("what a shelf shows", () => {
  const free1 = { kind: "questions" as const, priceCents: 0, intensity: 1 };
  const paid3 = { kind: "questions" as const, priceCents: 690, intensity: 3 };
  const dare2 = { kind: "challenge" as const, priceCents: 590, intensity: 2 };

  test("a world shows its own packs, all shows every pack", () => {
    expect(inView(dare2, "games")).toBe(true);
    expect(inView(dare2, "questions")).toBe(false);
    expect(inView(dare2, "all")).toBe(true);
  });

  test("spice and free together", () => {
    expect(matchesStore(free1, { view: "questions", level: 1 })).toBe(true);
    expect(matchesStore(paid3, { view: "questions", level: 1 })).toBe(false);
    expect(matchesStore(paid3, { view: "all", free: true })).toBe(false);
    expect(matchesStore(free1, { view: "all", free: true, level: 1 })).toBe(true);
  });

  test("the filter offers only the steps that have packs, lowest first", () => {
    expect(levelsOf([paid3, free1, dare2, { intensity: 3 }])).toEqual([1, 2, 3]);
    expect(levelsOf([])).toEqual([]);
  });
});
