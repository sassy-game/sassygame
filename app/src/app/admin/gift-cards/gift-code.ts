/**
 * Is this a gift card's code (SG-7KQ4-M9XP), whole or still being typed? Order numbers begin with SG too (SG-1042,
 * SGA-5003): only digits follow there.
 */
export function looksLikeGiftCode(q: string): "whole" | "part" | null {
  const v = q.toUpperCase().replace(/[\s-]+/g, "");
  if (!/^SG[A-Z0-9]+$/.test(v) || /^SG[A-Z]?\d*$/.test(v)) return null;
  return v.length === 10 ? "whole" : v.length < 10 ? "part" : null;
}
