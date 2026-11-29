import { describe, expect, test } from "vitest";
import { localeFromAcceptLanguage } from "@/i18n/config";
import { AREAS } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { safeNext } from "@/lib/safe-next";

/** Every key path of a dictionary, leaves only. */
function paths(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => paths(v, prefix ? `${prefix}.${k}` : k));
}

describe("dictionaries", () => {
  for (const [name, area] of Object.entries(AREAS)) {
    test(`${name}: en and ru have exactly the Estonian keys, none empty`, () => {
      const et = paths(area.et).sort();
      expect(paths(area.en).sort()).toEqual(et);
      expect(paths(area.ru).sort()).toEqual(et);
      for (const locale of ["et", "en", "ru"] as const) {
        const leaves = paths(area[locale]).map((p) => p.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown>)[k], area[locale]));
        for (const leaf of leaves) expect(typeof leaf === "string" && leaf.trim().length > 0, `${name}.${locale}`).toBe(true);
      }
    });
  }
});

describe("i18n helpers", () => {
  test("pick falls back et → en → ru", () => {
    expect(pick({ et: "a", en: "b" }, "en")).toBe("b");
    expect(pick({ et: "a" }, "ru")).toBe("a");
    expect(pick({ ru: "c" }, "en")).toBe("c");
  });
  test("Accept-Language picks the best supported locale", () => {
    expect(localeFromAcceptLanguage("ru-RU,ru;q=0.9,en;q=0.8")).toBe("ru");
    expect(localeFromAcceptLanguage("de-DE,en;q=0.5")).toBe("en");
    expect(localeFromAcceptLanguage("fi")).toBe("et");
  });
  test("safeNext keeps same-site paths only", () => {
    expect(safeNext("/en/account", "/x")).toBe("/en/account");
    expect(safeNext("//evil.com", "/x")).toBe("/x");
    expect(safeNext("/\\evil.com", "/x")).toBe("/x");
    expect(safeNext("https://evil.com", "/x")).toBe("/x");
    expect(safeNext("/	/evil.com", "/x")).toBe("/x");
    expect(safeNext("/%2F%2Fevil.com", "/x")).toBe("/%2F%2Fevil.com");
    expect(safeNext("/.//evil.com", "/x")).toBe("/x");
    expect(safeNext("/a/..//evil.com", "/x")).toBe("/x");
    expect(safeNext("/en/play/a?x=1#y", "/x")).toBe("/en/play/a?x=1#y");
  });
});
