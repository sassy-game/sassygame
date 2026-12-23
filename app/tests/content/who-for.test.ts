import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { LOCALES } from "@/i18n/config";
import { loadWhoFor, parseWhoFor, saveWhoFor, startPack, WHO_DEFAULTS, WHO_KEYS } from "@/domain/who-for";
import { makePack, makeTestDb, tx } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const input = (over: Record<string, unknown> = {}) => ({
  title: tx("Kellele?"),
  ...Object.fromEntries(WHO_KEYS.map((k) => [k, { name: tx(`Nimi ${k}`), text: tx(`Tekst ${k}`), packId: "" }])),
  ...over,
});

describe("Kellele mäng sobib?", () => {
  test("nothing stored: our texts, in every language, short enough for the admin's own limits", async () => {
    expect(await loadWhoFor(db)).toEqual(WHO_DEFAULTS);
    for (const k of WHO_KEYS)
      for (const l of LOCALES) {
        expect(WHO_DEFAULTS[k].name[l]!.length).toBeLessThanOrEqual(24);
        expect(WHO_DEFAULTS[k].text[l]!.length).toBeLessThanOrEqual(200);
      }
  });

  test("a broken stored value falls back to its default, the rest is kept", () => {
    const v = parseWhoFor({ title: 5, night: { name: { et: "Öö" }, text: "x", packId: "no" }, date: "nope" });
    expect(v.title).toEqual(WHO_DEFAULTS.title);
    expect(v.night.name).toEqual({ et: "Öö" });
    expect(v.night.text).toEqual(WHO_DEFAULTS.night.text);
    expect(v.night.packId).toBeUndefined();
    expect(v.date).toEqual(WHO_DEFAULTS.date);
    expect(parseWhoFor(null)).toEqual(WHO_DEFAULTS);
  });

  test("the pack to start with: the demo one until she chooses, hers after that, none when she wants none", async () => {
    const demo = await makePack(db, { slug: "first-spark" });
    const own = await makePack(db, { slug: "own" });
    const packs = [demo, own];
    expect(startPack(await loadWhoFor(db), "night", packs)?.id).toBe(demo.id);
    expect(startPack(await loadWhoFor(db), "date", packs)).toBeNull();
    const r = await saveWhoFor(db, input({ night: { name: tx("Öö"), text: tx("Tekst"), packId: own.id } }));
    expect(r.ok).toBe(true);
    const conf = await loadWhoFor(db);
    expect(startPack(conf, "night", packs)?.id).toBe(own.id);
    expect(startPack(conf, "long", packs)).toBeNull();
    // the pack left the store: no link to a page that is not there
    expect(startPack(conf, "night", [demo])).toBeNull();
  });

  test("an empty Estonian name is refused and changes nothing", async () => {
    const before = await loadWhoFor(db);
    const r = await saveWhoFor(db, input({ date: { name: { en: "A date" }, text: tx("x"), packId: "" } }));
    expect(r).toEqual({ ok: false, errors: { "date.name.et": "Eestikeelne tekst on kohustuslik." } });
    expect(await loadWhoFor(db)).toEqual(before);
  });
});
