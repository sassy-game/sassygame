// The shape of a gift card's code, without the database: the checkout, the admin and its search read a code the same way.

/** Letters and digits that are not mistaken for one another when read aloud or copied by hand. */
export const GIFT_ALPHABET = "ACDEFGHJKMNPQRTUVWXY34679";

const bare = (input: string) => input.toUpperCase().replace(/[\s\u2010-\u2015-]+/g, "");

/** The code as stored, from what was typed ("sg 7kq4 m9xp"); null when it cannot be a gift card's. */
export function normalizeGiftCode(input: unknown): string | null {
  const v = typeof input === "string" ? bare(input) : "";
  if (v.length !== 10 || !v.startsWith("SG") || [...v.slice(2)].some((c) => !GIFT_ALPHABET.includes(c))) return null;
  return `SG-${v.slice(2, 6)}-${v.slice(6)}`;
}

/**
 * Is there a gift card's code in a search? A code is as good as money and must not go into an address, so when in doubt
 * it is looked up first. `sure`: it can be nothing else; otherwise it may also be an order number (SG-34679346) or a
 * name of eight letters. `part`: one still being typed.
 */
export function giftCodeIn(q: string): { kind: "whole"; code: string; sure: boolean } | { kind: "part" } | null {
  const v = bare(q);
  const digits = /^SG[A-Z]?\d*$/.test(v);
  const found = v.match(new RegExp(`SG[${GIFT_ALPHABET}]{8}`))?.[0] ?? (new RegExp(`^[${GIFT_ALPHABET}]{8}$`).test(v) ? `SG${v}` : null);
  if (found) return { kind: "whole", code: normalizeGiftCode(found)!, sure: v.startsWith("SG") && !digits };
  if (digits || q.includes("@")) return null;
  // one character short of, or wrong in, a code is still nearly the code
  const begun = /^SG[A-Z0-9]+$/.test(v) || (/^[A-Z0-9]{4}[\s\u2010-\u2015-]+[A-Z0-9]{1,4}$/i.test(q.trim()) && /\d/.test(v));
  return begun ? { kind: "part" } : null;
}
