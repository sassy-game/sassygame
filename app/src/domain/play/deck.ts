// The SURPRISE deck: a shuffled order of card indexes, drawn one by one without repeats.
// The shuffle is seeded, so the same seed rebuilds the same order after a reload (the seed lives in localStorage).

/** mulberry32: a tiny seeded random generator, numbers in [0, 1). Good enough for shuffling cards, not for secrets. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0..n-1 in a Fisher–Yates order decided by the seed. */
export function shuffledOrder(n: number, seed: number): number[] {
  const order = Array.from({ length: Math.max(0, n) }, (_, i) => i);
  const random = seededRandom(seed);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * A CHALLENGES deck's order: the cards marked `fixed` (the red deed cards) stay at their place in the pack, where the
 * admin put them (Maria, 21.12); the others are shuffled by the seed into the places in between.
 */
export function deckOrder(fixed: boolean[], seed: number): number[] {
  const loose = fixed.flatMap((f, i) => (f ? [] : [i]));
  const mixed = shuffledOrder(loose.length, seed).map((k) => loose[k]);
  let next = 0;
  return fixed.map((f, i) => (f ? i : mixed[next++]));
}

export type Deck = {
  /** Card indexes in draw order. */
  order: number[];
  /** How many have been drawn: order[drawn - 1] is the card on the table. */
  drawn: number;
};

/** A fresh deck of n cards. `drawn` (from a saved game) is clamped to the deck. */
export function newDeck(n: number, seed: number, drawn = 0): Deck {
  const order = shuffledOrder(n, seed);
  return { order, drawn: Math.min(Math.max(0, Math.floor(drawn) || 0), order.length) };
}

export const cardsLeft = (deck: Deck) => deck.order.length - deck.drawn;
export const deckDone = (deck: Deck) => deck.drawn >= deck.order.length;

/** The card on the table, or null before the first draw. */
export const currentCard = (deck: Deck): number | null => (deck.drawn > 0 ? deck.order[deck.drawn - 1] : null);

/** Draws the next card. A used-up deck stays as it is (reshuffle first). */
export function draw(deck: Deck): Deck {
  return deckDone(deck) ? deck : { ...deck, drawn: deck.drawn + 1 };
}

/**
 * A new round with every card back in. The first card of the new round is never the last one of the old round,
 * so a reshuffle cannot show the same card twice in a row.
 */
export function reshuffle(deck: Deck, seed: number): Deck {
  const last = currentCard(deck);
  const order = shuffledOrder(deck.order.length, seed);
  if (order.length > 1 && last !== null && order[0] === last) [order[0], order[1]] = [order[1], order[0]];
  return { order, drawn: 0 };
}

/** A new random seed (a 32-bit integer). */
export const randomSeed = () => Math.floor(Math.random() * 4294967296);
