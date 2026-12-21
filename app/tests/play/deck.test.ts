import { describe, expect, test } from "vitest";
import { cardsLeft, currentCard, deckDone, deckOrder, draw, newDeck, reshuffle, seededRandom, shuffledOrder } from "@/domain/play/deck";

const drawAll = (n: number, seed: number) => {
  let deck = newDeck(n, seed);
  const seen: number[] = [];
  while (!deckDone(deck)) {
    deck = draw(deck);
    seen.push(currentCard(deck)!);
  }
  return { deck, seen };
};

describe("surprise deck", () => {
  test("the random generator is deterministic and stays in [0, 1)", () => {
    const a = seededRandom(42);
    const b = seededRandom(42);
    for (let i = 0; i < 200; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
  });

  test("a shuffle is a permutation, the same for the same seed", () => {
    for (const seed of [1, 7, 123456, 4294967295]) {
      const order = shuffledOrder(12, seed);
      expect([...order].sort((x, y) => x - y)).toEqual(Array.from({ length: 12 }, (_, i) => i));
      expect(shuffledOrder(12, seed)).toEqual(order);
    }
    expect(shuffledOrder(12, 1)).not.toEqual(shuffledOrder(12, 2));
  });

  test("drawing shows every card exactly once, then the deck is used up", () => {
    const { deck, seen } = drawAll(9, 99);
    expect(seen).toHaveLength(9);
    expect(new Set(seen).size).toBe(9);
    expect(cardsLeft(deck)).toBe(0);
    expect(draw(deck)).toEqual(deck);
  });

  test("before the first draw there is no card on the table", () => {
    const deck = newDeck(3, 5);
    expect(currentCard(deck)).toBeNull();
    expect(cardsLeft(deck)).toBe(3);
  });

  test("a saved draw count is clamped to the deck", () => {
    expect(newDeck(4, 1, 2).drawn).toBe(2);
    expect(newDeck(4, 1, 99).drawn).toBe(4);
    expect(newDeck(4, 1, -3).drawn).toBe(0);
    expect(newDeck(4, 1, Number.NaN).drawn).toBe(0);
  });

  test("a reshuffle puts every card back and never repeats the last card first", () => {
    for (let seed = 0; seed < 300; seed++) {
      const { deck } = drawAll(5, seed);
      const last = currentCard(deck);
      const next = reshuffle(deck, seed + 1);
      expect(next.drawn).toBe(0);
      expect([...next.order].sort()).toEqual([0, 1, 2, 3, 4]);
      expect(next.order[0]).not.toBe(last);
    }
  });

  test("tiny decks", () => {
    expect(drawAll(0, 1).seen).toEqual([]);
    expect(deckDone(newDeck(0, 1))).toBe(true);
    const one = drawAll(1, 1);
    expect(one.seen).toEqual([0]);
    expect(reshuffle(one.deck, 2).order).toEqual([0]);
  });
});

describe("a CHALLENGES deck", () => {
  test("deed cards keep their place in the pack, the rest is shuffled around them", () => {
    // places 2, 5 and 9 are deed cards
    const fixed = Array.from({ length: 12 }, (_, i) => i === 2 || i === 5 || i === 9);
    const orders = [1, 2, 3, 4].map((seed) => deckOrder(fixed, seed));
    for (const order of orders) {
      expect([...order].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i));
      expect([order[2], order[5], order[9]]).toEqual([2, 5, 9]);
    }
    expect(new Set(orders.map((o) => o.join())).size).toBeGreaterThan(1);
    expect(deckOrder(fixed, 7)).toEqual(deckOrder(fixed, 7));
  });

  test("a deck of only deed cards plays in the pack's order", () => {
    expect(deckOrder([true, true, true], 3)).toEqual([0, 1, 2]);
  });
});
