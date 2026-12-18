import { describe, expect, test } from "vitest";
import { answersStyle, glue, longestWord, widestWord, wordEm, wordFit } from "@/domain/play/text";

describe("fitting card text", () => {
  test("longest word counts letters, not bytes", () => {
    expect(longestWord("Küünlavalgusõhtusöök või Öine jalutuskäik")).toBe(20);
    expect(longestWord("  ")).toBe(0);
  });

  test("a word's width follows Onest's letters, Cyrillic wider than Latin", () => {
    // measured in the browser: "Планы" 3.14 em, "Сюрпризы" 5.13 em; the table may be a little over, never far under
    expect(wordEm("Планы")).toBeGreaterThanOrEqual(3.1);
    expect(wordEm("Планы")).toBeLessThan(3.4);
    expect(wordEm("Сюрпризы")).toBeGreaterThanOrEqual(5.1);
    expect(wordEm("Сюрпризы")).toBeGreaterThan(wordEm("Surprise"));
    expect(wordEm("ill")).toBeLessThan(wordEm("mmm"));
  });

  test("a wider word gets a smaller cap, within bounds", () => {
    const cap = (t: string, where?: "card" | "button") => parseFloat(wordFit(t, where));
    expect(cap("Küünlavalgusõhtusöök")).toBeLessThan(cap("Öine jalutuskäik"));
    expect(cap("Küünlavalgusõhtusöök")).toBeCloseTo(92 / wordEm("Küünlavalgusõhtusöök"), 1);
    expect(cap("x".repeat(200))).toBe(4);
    expect(cap("a")).toBe(100);
    expect(wordFit("Küünlavalgusõhtusöök", "button")).toMatch(/cqi$/);
  });

  test("a one-letter word stays with the next one", () => {
    expect(glue("Я предпочитаю сюрпризы или планы?")).toBe("Я предпочитаю сюрпризы или планы?");
    expect(glue("и в доме")).toBe("и в доме");
    expect(glue("Plans or a surprise")).toBe("Plans or a surprise");
    expect(glue("plan A")).toBe("plan A");
    // glued words are measured as one
    expect(widestWord(glue("Я предпочитаю"))).toBeCloseTo(wordEm("Я предпочитаю"), 5);
  });

  test("both answers share one size and a minimum width from the wider word", () => {
    const s = answersStyle("Сюрпризы", "Планы") as Record<string, string>;
    expect(s["--fit"]).toBe(wordFit("Сюрпризы", "button"));
    expect(s["--min"]).toBe(`calc(${Math.ceil(wordEm("Сюрпризы") * 15 * 1.05)}px + 2rem + 2px)`);
  });
});
