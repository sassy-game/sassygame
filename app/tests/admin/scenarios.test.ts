import { beforeAll, describe, expect, test } from "vitest";
import type { Db } from "@/db/client";
import { BODY_MAX, createScenario, listScenarios, moveScenario, parseScenario, scenarioBody, timerProblem, updateScenario } from "@/domain/admin/scenarios";
import { makePack, makeTestDb } from "../helpers/db";

let db: Db;
beforeAll(async () => {
  db = await makeTestDb();
});

const form = (over: Record<string, unknown> = {}) => ({
  slug: "late-night",
  title: { et: "Hiline öö" },
  tagline: {},
  intro: {},
  setup: {},
  rules: { et: "Üks reegel\n\n  Teine reegel  \n" },
  body: { et: "Esimene lõik.\n\nTeine lõik.", en: "First." },
  timerMin: "",
  timerMax: "",
  coverKey: "",
  ...over,
});

describe("how long a scenario takes", () => {
  test("both empty, or 1 ≤ min ≤ max", () => {
    expect(timerProblem(null, null)).toBeNull();
    expect(timerProblem(10, 30)).toBeNull();
    expect(timerProblem(15, 15)).toBeNull();
    expect(timerProblem(10, null)?.field).toBe("timerMax");
    expect(timerProblem(null, 30)?.field).toBe("timerMin");
    expect(timerProblem(0, 30)?.field).toBe("timerMin");
    expect(timerProblem(30, 10)?.field).toBe("timerMax");
    expect(timerProblem(10, 601)?.field).toBe("timerMax");
  });

  test("the form says which field is wrong", () => {
    expect(parseScenario(form({ timerMin: "10", timerMax: "30" }))).toMatchObject({ ok: true, value: { timerMinMinutes: 10, timerMaxMinutes: 30 } });
    expect(parseScenario(form())).toMatchObject({ ok: true, value: { timerMinMinutes: null, timerMaxMinutes: null } });
    expect(parseScenario(form({ timerMin: "30", timerMax: "10" }))).toMatchObject({ ok: false, errors: { timerMax: expect.any(String) } });
    expect(parseScenario(form({ timerMin: "", timerMax: "10" }))).toMatchObject({ ok: false, errors: { timerMin: expect.any(String) } });
    expect(parseScenario(form({ timerMin: "1.5", timerMax: "10" }))).toMatchObject({ ok: false, errors: { timerMin: expect.any(String) } });
  });
});

describe("scenario texts", () => {
  test("the scenario is one text, its empty lines kept; rules one per line", () => {
    const r = parseScenario(form());
    expect(r.ok && r.value.steps).toEqual([{ et: "Esimene lõik.\n\nTeine lõik.", en: "First." }]);
    const empty = parseScenario(form({ body: { et: "  " } }));
    expect(empty.ok && empty.value.steps).toEqual([]);
    expect(r.ok && r.value.rules).toEqual({ et: "Üks reegel\nTeine reegel" });
  });

  test("a scenario written in steps opens in the editor as one text per language", () => {
    expect(scenarioBody([{ et: "Üks", en: "One" }, { et: "Kaks" }, { et: "Kolm", en: "Three" }])).toEqual({ et: "Üks\n\nKaks\n\nKolm", en: "One\n\nThree" });
    expect(scenarioBody([])).toEqual({});
  });

  test("too long a text is refused, with the language it is in", () => {
    const r = parseScenario(form({ body: { et: "a".repeat(BODY_MAX + 1) } }));
    expect(r).toMatchObject({ ok: false, errors: { "body.et": expect.any(String) } });
  });
});

describe("scenario slugs and order", () => {
  test("a slug is unique within its pack only", async () => {
    const room = await makePack(db, { kind: "scenarios", world: "room" });
    const other = await makePack(db, { kind: "scenarios", world: "room" });
    const v = parseScenario(form());
    if (!v.ok) throw new Error();
    const a = await createScenario(db, room.id, v.value);
    expect(a.ok).toBe(true);
    expect(await createScenario(db, room.id, v.value)).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });
    expect(await createScenario(db, other.id, v.value)).toMatchObject({ ok: true });

    const w = parseScenario(form({ slug: "second" }));
    if (!w.ok || !a.ok) throw new Error();
    const b = await createScenario(db, room.id, w.value);
    if (!b.ok) throw new Error();
    expect(await updateScenario(db, room.id, b.value.id, v.value)).toMatchObject({ ok: false, errors: { slug: expect.any(String) } });

    await moveScenario(db, room.id, b.value.id, "up");
    expect((await listScenarios(db, room.id)).map((s) => s.slug)).toEqual(["second", "late-night"]);
  });
});
