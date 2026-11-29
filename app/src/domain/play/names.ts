import type { Partner } from "./turns";

// Optional partner names (kept on the phone only) and the fallback "Partner 1/2" in the player's language.

export const NAME_MAX = 24;

/** Trimmed, inner whitespace collapsed, at most NAME_MAX characters. */
export function cleanName(raw: unknown): string {
  if (typeof raw !== "string") return "";
  return Array.from(raw.replace(/\s+/g, " ").trimStart()).slice(0, NAME_MAX).join("");
}

export type Names = [string, string];

/** Reads names back from storage; anything unexpected reads as no names. */
export function parseNames(json: string | null | undefined): Names {
  if (!json) return ["", ""];
  try {
    const v: unknown = JSON.parse(json);
    if (!Array.isArray(v)) return ["", ""];
    return [cleanName(v[0]), cleanName(v[1])];
  } catch {
    return ["", ""];
  }
}

/** The name to show for a partner: their own when given, else the fallback. */
export function partnerName(names: Names, p: Partner, fallbacks: Names): string {
  return names[p].trim() || fallbacks[p];
}
