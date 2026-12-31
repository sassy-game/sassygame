import { LOCALES } from "@/i18n/config";
import type { I18n } from "@/i18n/field";
import type { World } from "./game-kinds";

// The parts a letter of the owner's own is put together from. Pure, so the admin's editor and the database schema can
// both use it; the rules for what may be saved are in campaigns.ts.

export const BLOCK_KINDS = ["picture", "heading", "text", "packs", "code", "button"] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

const PLACES = ["home", "store", "bundle", "giftCard", "questions", "games", "room"] as const;
/** Where a picture or a button leads: a page of the site, one pack, or nowhere. */
export type Target = "none" | "home" | "store" | "bundle" | "giftCard" | World | `pack:${string}`;

const PACK_TARGET = /^pack:[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isTarget = (v: unknown): v is Target =>
  typeof v === "string" && (v === "none" || (PLACES as readonly string[]).includes(v) || PACK_TARGET.test(v));

/** `id`: short, only to keep the part's fields together in the form. */
export type CampaignBlock = { id: string } & (
  | { is: "picture"; /** "photo:<name>" (ours) or "media:<key>" (her own). */ photo: string; to: Target }
  | { is: "heading"; text: I18n }
  | { is: "text"; text: I18n }
  | { is: "packs"; packIds: string[] }
  | { is: "code"; codeId: string | null }
  | { is: "button"; label: I18n; to: Target }
);

/** A part's name in the form. */
export const BLOCK_KEY = /^[a-z0-9]{1,16}$/;
export const MAX_BLOCKS = 20;
export const MAX_PACKS = 6;
export const TEXT_MAX = { subject: 120, preheader: 150, heading: 60, text: 1500, button: 40 } as const;

/** The parts that a form's fields list ("order[]", "b.<part>.<field>"), as they stand there: nothing is checked but the shape. */
export function keptBlocks(entries: [string, string][]): CampaignBlock[] {
  const all = (name: string) => entries.filter(([k]) => k === name).map(([, v]) => v);
  return [...new Set(all("order[]"))].filter((id) => BLOCK_KEY.test(id)).slice(0, MAX_BLOCKS).flatMap((id): CampaignBlock[] => {
    const one = (field: string) => all(`b.${id}.${field}`)[0] ?? "";
    const texts = (field: string): I18n => Object.fromEntries(LOCALES.map((l) => [l, one(`${field}.${l}`)]));
    const to = isTarget(one("to")) ? (one("to") as Target) : "store";
    switch (one("is") as BlockKind) {
      case "picture":
        return [{ id, is: "picture", photo: one("photo"), to }];
      case "heading":
        return [{ id, is: "heading", text: texts("text") }];
      case "text":
        return [{ id, is: "text", text: texts("text") }];
      case "packs":
        return [{ id, is: "packs", packIds: all(`b.${id}.packIds[]`) }];
      case "code":
        return [{ id, is: "code", codeId: one("codeId") || null }];
      case "button":
        return [{ id, is: "button", label: texts("label"), to }];
      default:
        return [];
    }
  });
}
