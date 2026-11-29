import { describe, expect, test } from "vitest";
import { addRound, emptyScores, emptyTally, isMatch, leader, parseScores, parseTally, scoreGuess } from "@/domain/play/scoring";
import { guessRoles, other, turnOf } from "@/domain/play/turns";

describe("this or that", () => {
  test("a match is the same choice", () => {
    expect(isMatch("a", "a")).toBe(true);
    expect(isMatch("a", "b")).toBe(false);
  });

  test("the tally counts rounds and matches", () => {
    let t = emptyTally();
    t = addRound(t, "a", "a");
    t = addRound(t, "a", "b");
    t = addRound(t, "b", "b");
    expect(t).toEqual({ matches: 2, rounds: 3 });
  });

  test("a saved tally is read back only when it makes sense", () => {
    expect(parseTally({ matches: 1, rounds: 3 })).toEqual({ matches: 1, rounds: 3 });
    expect(parseTally({ matches: 4, rounds: 3 })).toBeNull();
    expect(parseTally({ matches: -1, rounds: 3 })).toBeNull();
    expect(parseTally({ matches: 1.5, rounds: 3 })).toBeNull();
    expect(parseTally("x")).toBeNull();
    expect(parseTally(null)).toBeNull();
  });
});

describe("guess", () => {
  test("a right guess gives the guesser a point, a wrong one nothing", () => {
    let s = emptyScores();
    s = scoreGuess(s, 1, true);
    s = scoreGuess(s, 0, false);
    s = scoreGuess(s, 1, true);
    s = scoreGuess(s, 0, true);
    expect(s).toEqual([1, 2]);
  });

  test("scoring does not change the old scores", () => {
    const before = emptyScores();
    scoreGuess(before, 0, true);
    expect(before).toEqual([0, 0]);
  });

  test("leader, or null on a tie", () => {
    expect(leader([3, 1])).toBe(0);
    expect(leader([1, 3])).toBe(1);
    expect(leader([2, 2])).toBeNull();
  });

  test("saved scores are read back only as two non-negative counts", () => {
    expect(parseScores([2, 0])).toEqual([2, 0]);
    expect(parseScores([2])).toBeNull();
    expect(parseScores([2, -1])).toBeNull();
    expect(parseScores(["1", 0])).toBeNull();
    expect(parseScores(undefined)).toBeNull();
  });
});

describe("turns and roles", () => {
  test("partners take turns, the first partner starts", () => {
    expect([0, 1, 2, 3, 4].map(turnOf)).toEqual([0, 1, 0, 1, 0]);
    expect(other(0)).toBe(1);
    expect(other(1)).toBe(0);
  });

  test("guess roles alternate every card and are never the same person", () => {
    expect(guessRoles(0)).toEqual({ answerer: 0, guesser: 1 });
    expect(guessRoles(1)).toEqual({ answerer: 1, guesser: 0 });
    expect(guessRoles(2)).toEqual({ answerer: 0, guesser: 1 });
    for (let i = 0; i < 20; i++) {
      const r = guessRoles(i);
      expect(r.answerer).not.toBe(r.guesser);
      expect(r.answerer).not.toBe(guessRoles(i + 1).answerer);
    }
  });

  test("each partner answers equally often over an even number of cards", () => {
    const answered = [0, 0];
    for (let i = 0; i < 10; i++) answered[guessRoles(i).answerer] += 1;
    expect(answered).toEqual([5, 5]);
  });
});
