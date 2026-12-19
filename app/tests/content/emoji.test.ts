import { existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { emojiAsOne, emojiFile, splitEmoji } from "@/lib/emoji";
import { widestWord, wordEm } from "@/domain/play/text";

const emojiOf = (text: string) => splitEmoji(text).flatMap((p) => ("emoji" in p ? [p.file] : []));

describe("emoji in the owner's texts", () => {
  test("text without emoji stays one piece", () => {
    expect(splitEmoji("Mis oli esimene asi?")).toEqual([{ text: "Mis oli esimene asi?" }]);
    expect(splitEmoji("")).toEqual([{ text: "" }]);
  });

  test("emoji are cut out with the text around them kept", () => {
    expect(splitEmoji("Kuum 🔥 ja vürtsikas 🌶️!")).toEqual([
      { text: "Kuum " },
      { emoji: "🔥", file: "1f525" },
      { text: " ja vürtsikas " },
      { emoji: "🌶️", file: "1f336" },
      { text: "!" },
    ]);
  });

  test("a sequence is one picture: skin tones, joined emoji, keycaps", () => {
    expect(emojiOf("👋🏽")).toEqual(["1f44b_1f3fd"]);
    expect(emojiOf("❤️‍🔥")).toEqual(["2764_200d_1f525"]);
    expect(emojiOf("👩‍❤️‍💋‍👨")).toEqual(["1f469_200d_2764_200d_1f48b_200d_1f468"]);
    expect(emojiOf("1️⃣")).toEqual(["0031_20e3"]);
  });

  test("characters that are text by default stay text unless the text asks for an emoji", () => {
    expect(emojiOf("© 2026 ™ ☺ 123 #")).toEqual([]);
    expect(emojiOf("©️ ☺️")).toEqual(["00a9", "263a"]);
  });

  test("the plain heart is shown red, as on most phones", () => {
    expect(emojiOf("Ma ❤ sind")).toEqual(["2764"]);
    expect(emojiOf("❤️")).toEqual(["2764"]);
  });

  test("flags are left to the device (the picture set has none)", () => {
    expect(emojiOf("Eesti 🇪🇪 ja 🏴󠁧󠁢󠁳󠁣󠁴󠁿")).toEqual([]);
  });

  test("the file name drops FE0F and pads to four digits", () => {
    expect(emojiFile("☺️")).toBe("263a");
    expect(emojiFile("#️⃣")).toBe("0023_20e3");
  });

  test("an emoji counts as one wide letter when a card's text is fitted", () => {
    expect(emojiAsOne("a👩‍❤️‍💋‍👨b", "_")).toBe("a_b");
    // a family emoji is 7 code points, but one picture of about 1.3 em
    expect(wordEm("👩‍❤️‍💋‍👨")).toBeCloseTo(1.3);
    expect(wordEm("🔥")).toBeGreaterThan(wordEm("a"));
    expect(widestWord("Kuum 🔥🔥🔥")).toBeCloseTo(3.9);
  });
});

describe("the picture set (public/emoji)", () => {
  const dir = path.join(process.cwd(), "public", "emoji");
  const have = new Set(readdirSync(dir).map((f) => f.replace(/\.webp$/, "")));
  const missing = (texts: string[]) => texts.map((t) => [t, emojiOf(t)[0]] as const).filter(([, f]) => f && !have.has(f));

  test("its licence travels with it", () => {
    expect(existsSync(path.join(dir, "LICENSE"))).toBe(true);
  });

  test("every emoji this engine knows as a single picture has one", () => {
    const singles: string[] = [];
    for (let cp = 0xa0; cp <= 0x1ffff; cp++) {
      const c = String.fromCodePoint(cp);
      if (/\p{Regional_Indicator}/u.test(c)) continue;
      if (/\p{Emoji_Presentation}/u.test(c)) singles.push(c);
      else if (/\p{Emoji}/u.test(c) && /\p{Extended_Pictographic}/u.test(c)) singles.push(`${c}\uFE0F`);
    }
    expect(singles.length).toBeGreaterThan(1300);
    expect(missing(singles)).toEqual([]);
  });

  test("every skin tone of every emoji that takes one has one", () => {
    const toned: string[] = [];
    for (let cp = 0x261d; cp <= 0x1ffff; cp++) {
      const c = String.fromCodePoint(cp);
      if (!/\p{Emoji_Modifier_Base}/u.test(c)) continue;
      for (let tone = 0x1f3fb; tone <= 0x1f3ff; tone++) toned.push(c + String.fromCodePoint(tone));
    }
    expect(toned.length).toBeGreaterThan(500);
    // newer than the set (Unicode 17 gave the family 👪 skin tones): the device's own emoji stands in (emoji.tsx)
    const newer = /^1f46a_/;
    expect(missing(toned).filter(([, f]) => !newer.test(f))).toEqual([]);
  });
});
