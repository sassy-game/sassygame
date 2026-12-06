import { statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, test } from "vitest";
import { pageMetadata, SHARE_IMAGE, siteOpenGraph } from "@/components/content/metadata";
import { routes } from "@/lib/routes";
import { config } from "@/proxy";

const store = (image?: string) => pageMetadata({ locale: "en", path: routes.store, title: "Store", description: "Every pack.", image });

describe("link previews", () => {
  test("a page without a picture of its own shows the share picture, as a large card", () => {
    const m = store();
    expect(m.openGraph).toMatchObject({ title: "Store · SASSYGAME", description: "Every pack.", url: "/en/store", siteName: "SASSYGAME", locale: "en_GB" });
    expect(m.openGraph?.images).toEqual([SHARE_IMAGE]);
    expect(m.twitter).toMatchObject({ card: "summary_large_image", images: [SHARE_IMAGE] });
  });

  test("a page with its own picture shows that one", () => {
    const m = store("/media/covers/a.jpg");
    expect(m.openGraph?.images).toEqual([{ url: "/media/covers/a.jpg" }]);
    expect(m.twitter).toMatchObject({ card: "summary_large_image", images: [{ url: "/media/covers/a.jpg" }] });
  });

  test("the page names itself in every language", () => {
    const m = pageMetadata({ locale: "ru", path: (l) => routes.pack(l, "first-date"), title: "Pack" });
    expect(m.alternates).toMatchObject({
      canonical: "/ru/packs/first-date",
      languages: { et: "/et/packs/first-date", en: "/en/packs/first-date", ru: "/ru/packs/first-date" },
    });
    expect(m.openGraph).toMatchObject({ locale: "ru_RU", alternateLocale: ["et_EE", "en_GB"] });
  });

  test("a layout's default carries the site name and the share picture, and leaves the title to the page", () => {
    const og = siteOpenGraph("et");
    expect(og).toEqual({ siteName: "SASSYGAME", type: "website", locale: "et_EE", images: [SHARE_IMAGE] });
    expect(og).not.toHaveProperty("title");
  });
});

describe("the share picture", () => {
  test("is a file in public/, 1200 × 630, small enough for every chat app", () => {
    expect(SHARE_IMAGE).toMatchObject({ width: 1200, height: 630, type: "image/jpeg" });
    const file = fileURLToPath(new URL(`../../public${SHARE_IMAGE.url}`, import.meta.url));
    const { size } = statSync(file);
    expect(size).toBeGreaterThan(10_000);
    expect(size).toBeLessThan(300_000);
  });

  test("is not behind the staging gate: the proxy leaves its address alone", () => {
    const proxied = new RegExp(`^${config.matcher[0]}$`);
    expect(proxied.test(SHARE_IMAGE.url)).toBe(false);
    // while pages and other files still go through it
    expect(proxied.test("/en/store")).toBe(true);
    expect(proxied.test("/media/covers/a.jpg")).toBe(true);
    expect(proxied.test("/ogre")).toBe(true);
  });
});
