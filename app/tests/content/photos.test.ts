import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { packPhoto, photo, photoNameFor, PHOTOS, scenarioPhoto } from "@/components/photo/photos";

const publicFile = (src: string) => fileURLToPath(new URL(`../../public${src}`, import.meta.url));

describe("photos of direction F", () => {
  test("every photo exists in both sizes", () => {
    for (const name of PHOTOS) {
      expect(existsSync(publicFile(`/photos/${name}.webp`)), name).toBe(true);
      expect(existsSync(publicFile(`/photos/${name}-480.webp`)), name).toBe(true);
    }
  });

  test("a pack with its own cover shows that cover", () => {
    expect(packPhoto({ slug: "first-spark", kind: "questions", coverKey: "covers/a b.jpg" })).toEqual({ src: "/media/covers/a%20b.jpg" });
    expect(scenarioPhoto({ slug: "slow-evening", coverKey: "covers/s.jpg" })).toEqual({ src: "/media/covers/s.jpg" });
  });

  test("a demo pack shows the photo chosen for it", () => {
    expect(packPhoto({ slug: "first-spark", kind: "questions", coverKey: null })).toEqual(photo("rose"));
    expect(scenarioPhoto({ slug: "slow-evening", coverKey: null })).toEqual(photo("feather"));
  });

  test("any other pack gets the same photo every time", () => {
    const a = photoNameFor("a-new-pack", "games");
    expect(photoNameFor("a-new-pack", "games")).toBe(a);
    expect(PHOTOS).toContain(a);
    expect(photo(a).srcSet).toBe(`/photos/${a}-480.webp 480w, /photos/${a}.webp 1000w`);
  });
});
