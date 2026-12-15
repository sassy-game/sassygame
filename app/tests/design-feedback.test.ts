import { NextRequest } from "next/server";
import { afterEach, describe, expect, test, vi } from "vitest";
import { proxy } from "@/proxy";
import { cleanText, composeFeedback, FEEDBACK_LIMIT_BYTES, readFeedback } from "@/server/design-feedback";

const HOST = "stage.example.test";

describe("design review comments", () => {
  test("reads a comment and tells robots, empty and broken posts apart", () => {
    expect(readFeedback("not json")).toEqual({ ok: false, error: "json" });
    expect(readFeedback("[1]")).toEqual({ ok: false, error: "json" });
    expect(readFeedback(JSON.stringify({ text: "  " }))).toEqual({ ok: false, error: "empty" });
    expect(readFeedback(JSON.stringify({ text: "x", website: "spam.example" }))).toEqual({ ok: true, robot: true });
    expect(readFeedback("x".repeat(FEEDBACK_LIMIT_BYTES + 1))).toEqual({ ok: false, error: "size" });
    expect(readFeedback(JSON.stringify({ mood: "like" }))).toMatchObject({ ok: true, robot: false });
    expect(readFeedback(JSON.stringify({ mood: "other" }))).toEqual({ ok: false, error: "empty" });
  });

  test("strips control characters and cuts to length", () => {
    expect(cleanText("  a\u0000b\u001bc \n", 10)).toBe("abc");
    expect(cleanText("abcdef", 3)).toBe("abc");
    expect(cleanText(42, 3)).toBe("");
  });

  test("words the message with the option, screen, place and a same-site link only", () => {
    const text = composeFeedback(
      {
        name: "Maria",
        mood: "change",
        text: "Pealkiri suuremaks",
        option: { letter: "F", name: "Vera" },
        screen: { title: "Home" },
        place: { label: "Küsimused", snippet: "Vestlus, mis viib sügavamale" },
        device: "phone",
        width: 390.4,
        link: `https://${HOST}/design/vera/home.html?sgfb=x`,
      },
      HOST,
    );
    expect(text.split("\n")).toEqual([
      "💬 Maria: kommentaar",
      "✏️ Muuda",
      "",
      "Pealkiri suuremaks",
      "",
      "Variant: F Vera",
      "Ekraan: Home",
      "Koht: Küsimused",
      "Tekst seal: Vestlus, mis viib sügavamale",
      "Seade: telefon, 390 px",
      `Näita kohta: https://${HOST}/design/vera/home.html?sgfb=x`,
    ]);
    const foreign = composeFeedback({ text: "x", link: "https://evil.example/", url: "http://stage.example.test/" }, HOST);
    expect(foreign).not.toContain("evil.example");
    expect(foreign).not.toContain("http://");
    expect(foreign.startsWith("💬 Keegi: kommentaar")).toBe(true);
    expect(composeFeedback({ text: "y".repeat(5000) }, HOST).length).toBeLessThanOrEqual(3900);
  });
});

describe("the design review pages (/design)", () => {
  afterEach(() => vi.unstubAllEnvs());
  const visit = (path: string) => proxy(new NextRequest(new URL(path, "https://stage.example.test")));

  test("sit behind the staging gate, the comment route included", async () => {
    vi.stubEnv("SITE_GATE", "letmein");
    const page = await visit("/design/vera/home.html");
    expect(new URL(page.headers.get("location")!).pathname).toBe("/gate");
    expect((await visit("/api/design-feedback")).status).toBe(401);
  });

  test("are not sent to a language address", async () => {
    vi.stubEnv("SITE_GATE", "");
    for (const path of ["/design", "/design/vera/home.html"]) expect((await visit(path)).headers.get("location")).toBeNull();
    expect((await visit("/designs")).headers.get("location")).not.toBeNull();
  });
});
