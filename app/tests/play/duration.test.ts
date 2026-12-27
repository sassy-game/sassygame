import { describe, expect, test } from "vitest";
import { DURATION_CAP_MINUTES, durationOf } from "@/domain/play/duration";

describe("how long a scenario takes", () => {
  test("nothing written: nothing said", () => {
    expect(durationOf(null, null)).toBeNull();
    expect(durationOf(undefined, undefined)).toBeNull();
  });

  test("both as given; one alone stands for both; swapped ones are put in order", () => {
    expect(durationOf(10, 30)).toEqual({ min: 10, max: 30 });
    expect(durationOf(15, null)).toEqual({ min: 15, max: 15 });
    expect(durationOf(null, 20)).toEqual({ min: 20, max: 20 });
    expect(durationOf(30, 10)).toEqual({ min: 10, max: 30 });
  });

  test("kept within 1 minute and the cap", () => {
    expect(durationOf(0, 5000)).toEqual({ min: 1, max: DURATION_CAP_MINUTES });
    expect(durationOf(-5, -1)).toEqual({ min: 1, max: 1 });
  });
});
