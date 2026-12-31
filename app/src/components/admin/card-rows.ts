import type { CellField, StoredCard } from "@/domain/admin/card-cells";
import { hasOptionalPair, type CardType } from "@/domain/game-kinds";
import { LOCALES, type Locale } from "@/i18n/config";
import type { I18n } from "@/i18n/field";

// The rows of the card table (card-table.tsx) as data: what a row holds, what in it the server does not have yet, what is
// kept on the device, and how the server's cards and the rows being written come together. Pure, so it is tested.

export type Texts = { body: I18n; optionA: I18n; optionB: I18n };
export type Base = { type: CardType; level: number; texts: Texts };
export type Status = "idle" | "dirty" | "saving" | "invalid" | "failed" | "offline";
export type Row = {
  key: string;
  /** null: not stored yet (the new row, or one being made) */
  id: string | null;
  /** the id the card gets when it is made: sent again after a lost answer, it is still the same card */
  newId: string;
  type: CardType;
  level: number;
  texts: Texts;
  /** the stored version, to tell what changed */
  saved: Base | null;
  status: Status;
  errors: Record<string, string>;
  session?: boolean;
  attempts: number;
};

/** The parts of a card on screen, top to bottom. */
export const partsShown = (t: CardType): CellField[] => (t === "choice" || hasOptionalPair(t) ? ["body", "optionA", "optionB"] : ["body"]);
export const clean = (v: string | undefined) => (v ?? "").replace(/\r\n?/g, "\n").trim();
export const fromCard = (c: StoredCard): Row => ({
  key: c.id,
  id: c.id,
  newId: c.id,
  type: c.type,
  level: c.level,
  texts: { body: { ...c.body }, optionA: { ...c.optionA }, optionB: { ...c.optionB } },
  saved: { type: c.type, level: c.level, texts: { body: c.body, optionA: c.optionA, optionB: c.optionB } },
  status: "idle",
  errors: {},
  attempts: 0,
});
/** A random UUID, also where the page is not on https (a phone on the local network has no crypto.randomUUID there). */
export function newUuid(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  return [...b].map((x, i) => ([4, 6, 8, 10].includes(i) ? "-" : "") + x.toString(16).padStart(2, "0")).join("");
}
let newRowNo = 0;
export const emptyRow = (type: CardType, level: number): Row => ({
  key: `new-${++newRowNo}`,
  id: null,
  newId: newUuid(),
  type,
  level,
  texts: { body: {}, optionA: {}, optionB: {} },
  saved: null,
  status: "idle",
  errors: {},
  attempts: 0,
});

export const hasText = (r: Row) => (["body", "optionA", "optionB"] as const).some((f) => LOCALES.some((l) => clean(r.texts[f][l])));
/** A row that holds a whole card: what the server will take. */
export function isWhole(r: Row) {
  const et = (f: CellField) => !!clean(r.texts[f].et);
  if (r.type === "choice") return et("optionA") && et("optionB");
  if (hasOptionalPair(r.type)) return et("body") && et("optionA") === et("optionB");
  return et("body");
}
/** The parts a language needs to count as there (the language meters, "Tõlge puudu"). */
export function needs(r: { type: CardType; texts: Texts }): CellField[] {
  if (r.type === "choice") return ["optionA", "optionB"];
  if (hasOptionalPair(r.type) && clean(r.texts.optionA.et)) return ["body", "optionA", "optionB"];
  return ["body"];
}
export const langDone = (r: Row, l: Locale) => needs(r).every((f) => !!clean(r.texts[f][l]));

export type Cell = { field: CellField; locale: Locale; value: string };
export function changes(r: Row): { type?: CardType; level?: number; cells: Cell[] } | null {
  const s = r.saved;
  const cells: Cell[] = [];
  for (const field of ["body", "optionA", "optionB"] as const)
    for (const locale of LOCALES) if (clean(r.texts[field][locale]) !== clean(s?.texts[field][locale])) cells.push({ field, locale, value: clean(r.texts[field][locale]) });
  const type = s && r.type !== s.type ? r.type : undefined;
  const level = s && r.level !== s.level ? r.level : undefined;
  return cells.length || type || level ? { type, level, cells } : null;
}
export const allCells = (r: Row): Cell[] =>
  (["body", "optionA", "optionB"] as const).flatMap((field) => LOCALES.flatMap((locale) => (clean(r.texts[field][locale]) ? [{ field, locale, value: clean(r.texts[field][locale]) }] : [])));

// ------------------------------------------------------------ kept on the device

export type KeptCard = { id: string | null; newId?: string; type: CardType; level: number; texts: Texts };
export const KEPT_SIG = "cards";

/** The rows whose changes the server does not have: a card's edits, a new card's text. */
export const unsentRows = (list: Row[]) => list.filter((r) => (r.id ? !!changes(r) : hasText(r)));
export const keptOf = (r: Row): KeptCard => ({ id: r.id, newId: r.newId, type: r.type, level: r.level, texts: r.texts });

export const isI18n = (v: unknown): v is I18n => !!v && typeof v === "object" && Object.values(v).every((x) => typeof x === "string");
export function asKept(raw: string, types: CardType[]): KeptCard | null {
  try {
    const c = JSON.parse(raw) as Partial<KeptCard>;
    const t = c.texts;
    if (!t || !isI18n(t.body) || !isI18n(t.optionA) || !isI18n(t.optionB)) return null;
    if (typeof c.level !== "number" || c.level < 1 || c.level > 5) return null;
    const newId = typeof c.newId === "string" ? c.newId : undefined;
    return { id: typeof c.id === "string" ? c.id : null, newId, type: types.includes(c.type as CardType) ? (c.type as CardType) : types[0], level: c.level, texts: t };
  } catch {
    return null;
  }
}

/** What was changed by hand since the page opened: a cell, the type or the level of a row. */
export type Mine = (what: `${CellField}|${Locale}` | "type" | "level") => boolean;

/** A row with the texts kept for it put back, but for what was changed since. */
export function withKept(r: Row, c: KeptCard, mine: Mine): Row {
  const part = (f: CellField) => Object.fromEntries(LOCALES.map((l) => [l, (mine(`${f}|${l}`) ? r : c).texts[f][l] ?? ""]));
  return {
    ...r,
    type: (mine("type") ? r : c).type,
    level: (mine("level") ? r : c).level,
    texts: { body: part("body"), optionA: part("optionA"), optionB: part("optionB") },
  };
}

/** The kept cards that still say something the server does not have, those of a card that was made after all as its edits. */
export function stillKept(kept: KeptCard[], cards: StoredCard[]): KeptCard[] {
  const stored = new Map(cards.map((c) => [c.id, c]));
  return kept.flatMap((k) => {
    const c = !k.id && k.newId && stored.has(k.newId) ? { ...k, id: k.newId } : k;
    if (!c.id) return [c];
    const s = stored.get(c.id);
    return s && changes({ ...fromCard(s), type: c.type, level: c.level, texts: c.texts }) ? [c] : [];
  });
}

const storedOf = (c: StoredCard): Base => ({ type: c.type, level: c.level, texts: { body: c.body, optionA: c.optionA, optionB: c.optionB } });
const same = (a: StoredCard, b: StoredCard) => JSON.stringify(allCells(fromCard(a))) === JSON.stringify(allCells(fromCard(b))) && a.type === b.type && a.level === b.level;

/**
 * `r` with the card as the server has it now. What differs from `base` (what the server had, or was sent) was written
 * here and stays; the rest is the server's, so a change made in another window is not taken for one of ours and undone.
 */
export function takeStored(r: Row, base: Base, card: StoredCard): Row {
  const saved = storedOf(card);
  const part = (f: CellField) =>
    Object.fromEntries(
      LOCALES.flatMap((l) => {
        const [mine, theirs] = [r.texts[f][l], saved.texts[f][l]];
        // the same words: the field's own text stays, with a space that is still being typed after
        const v = clean(mine) !== clean(base.texts[f][l]) || clean(mine) === clean(theirs) ? mine : theirs;
        return v === undefined ? [] : [[l, v]];
      }),
    );
  return {
    ...r,
    id: card.id,
    type: r.type !== base.type ? r.type : saved.type,
    level: r.level !== base.level ? r.level : saved.level,
    texts: { body: part("body"), optionA: part("optionA"), optionB: part("optionB") },
    saved,
  };
}

/**
 * The page came again with the pack's cards (`next`; `before` is what it came with last time): cards pasted in bulk or
 * made in another window come in, those deleted elsewhere go. A row being written keeps its text, a card made here since
 * the page was read stays, one deleted here (`gone`) does not come back.
 */
export function mergeCards(rows: Row[], before: StoredCard[], next: StoredCard[], gone: ReadonlySet<string>): Row[] {
  const had = new Map(before.map((c) => [c.id, c]));
  const has = new Set(next.map((c) => c.id));
  const own = new Map(rows.map((r) => [r.id ?? r.newId, r]));
  const stored = next.flatMap((c) => {
    if (gone.has(c.id)) return [];
    const [fresh, r] = [fromCard(c), own.get(c.id)];
    if (!r) return [fresh];
    // nothing new since the last time: what this row knows is as new or newer (saved while the page was on its way)
    const last = had.get(c.id);
    if (r.id && last && same(last, c)) return [r];
    if (r.status === "idle") return [{ ...fresh, key: r.key }];
    return [r.saved ? takeStored(r, r.saved, c) : { ...r, id: c.id, saved: fresh.saved }];
  });
  const rest = rows.filter((r) => !has.has(r.id ?? r.newId));
  const made = rest.filter((r) => r.id && (!had.has(r.id) || r.status !== "idle"));
  return [...stored, ...made, ...rest.filter((r) => !r.id)];
}

export function insertAt<T>(list: T[], i: number, item: T): T[] {
  const copy = [...list];
  copy.splice(Math.max(0, Math.min(i, copy.length)), 0, item);
  return copy;
}
