import { describe, expect, test } from "vitest";
import { longestWord, wordFit } from "@/domain/play/text";

describe("fitting card text", () => {
  test("longest word counts letters, not bytes", () => {
    expect(longestWord("Küünlavalgusõhtusöök või Öine jalutuskäik")).toBe(20);
    expect(longestWord("  ")).toBe(0);
  });

  test("a longer word gets a smaller cap, within bounds", () => {
    const cap = (t: string, where?: "card" | "button") => parseFloat(wordFit(t, where));
    expect(cap("Küünlavalgusõhtusöök")).toBeLessThan(cap("Öine jalutuskäik"));
    // 20 letters at about 0.54 em in 84 % of the card: under 8 % of the card's width a letter-em.
    expect(cap("Küünlavalgusõhtusöök")).toBeCloseTo(84 / (0.54 * 20), 1);
    expect(cap("x".repeat(200))).toBe(4);
    expect(cap("a")).toBe(100);
    expect(wordFit("Küünlavalgusõhtusöök", "button")).toMatch(/cqi$/);
  });
});
