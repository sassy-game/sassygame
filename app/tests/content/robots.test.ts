import { afterEach, beforeEach, describe, expect, test } from "vitest";
import robots from "@/app/robots";
import { resetServerEnv } from "@/server/env";

const saved = { SITE_INDEX: process.env.SITE_INDEX, SITE_URL: process.env.SITE_URL };

const rule = () => {
  const r = robots();
  const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
  expect(rules).toHaveLength(1);
  const disallow = rules[0].disallow;
  return { ...r, rule: rules[0], disallow: Array.isArray(disallow) ? disallow : [disallow] };
};

beforeEach(() => {
  process.env.SITE_URL = "https://sassygame.example";
  resetServerEnv();
});

afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  resetServerEnv();
});

describe("robots.txt", () => {
  test("without SITE_INDEX everything is disallowed and no sitemap is announced", () => {
    delete process.env.SITE_INDEX;
    const r = rule();
    expect(r.rule.userAgent).toBe("*");
    expect(r.disallow).toEqual(expect.arrayContaining(["/", "/admin", "/api"]));
    expect(r.rule.allow).toBeUndefined();
    expect(r.sitemap).toBeUndefined();
  });

  test('anything but "1" still blocks crawling', () => {
    for (const v of ["0", "true", "yes", ""]) {
      process.env.SITE_INDEX = v;
      expect(rule().disallow).toContain("/");
    }
  });

  test("with SITE_INDEX=1 the site is open except /admin and /api, and the sitemap is listed", () => {
    process.env.SITE_INDEX = "1";
    const r = rule();
    expect(r.rule.allow).toBe("/");
    expect(r.disallow).toEqual(["/admin", "/api"]);
    expect(r.sitemap).toBe("https://sassygame.example/sitemap.xml");
  });
});
