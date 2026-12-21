"use client";

import { memo, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type KeyboardEvent } from "react";
import {
  createCardAction,
  duplicateCardAction,
  moveCardToAction,
  patchCardAction,
  removeCardAction,
  restoreCardAction,
} from "@/app/admin/_actions/card-table";
import { INTENSITY_LABEL } from "@/app/admin/packs/labels";
import type { CellField, StoredCard } from "@/domain/admin/card-cells";
import { hasOptionalPair, isDeedType, type CardType } from "@/domain/game-kinds";
import { LOCALES, type Locale } from "@/i18n/config";
import { cardPreview } from "./card-preview";
import type { I18n } from "@/i18n/field";
import { CardComposer } from "./card-composer";
import { useBlockDrag } from "./block-drag";
import { publishCardCount } from "./card-count";
import { Icon } from "./icons";
import { useFlip } from "./motion";
import { usePhoneLayout } from "./phone-layout";
import { useSaveHub } from "./save-hub";
import { useSheetDrag } from "./sheet-drag";
import { dropUnsaved, keepUnsaved, readUnsaved } from "./unsaved-store";
import desk from "./admin.module.css";
import styles from "./card-table.module.css";

type BlockDrag = ReturnType<typeof useBlockDrag>;

// The card table (docs/design/admin.md, 6.4): the cards of a pack as rows you type in, one column per language. Each row
// saves itself (800 ms after typing stops, at once on Enter, on leaving the row, on a level change); the last row is
// always an empty card, and Enter there makes the card and moves on to a new empty row. The screen is the truth: the
// server's answer only confirms a row or marks it. Delete is instant, with 7 s to take it back. On a phone new cards are
// written in the composer at the bottom of the screen (card-composer.tsx) instead of the empty last row. Cards that
// could not be sent are also kept on this device (unsaved-store.ts) and offered back when the pack opens again.
// On a phone (phone-pass 3.7, 3.8) each card is one block in one language; a tap opens it in a sheet with its level and
// all three languages, and the sheet's fields save the same way.

type Texts = { body: I18n; optionA: I18n; optionB: I18n };
type Base = { type: CardType; level: number; texts: Texts };
type Status = "idle" | "dirty" | "saving" | "invalid" | "failed" | "offline";
type Row = {
  key: string;
  /** null: not stored yet (the new row, or one being made) */
  id: string | null;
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

const DEBOUNCE_MS = 800;
const RETRY_MS = [2000, 5000, 10000, 20000];
const UNDO_MS = 7000;
const LANG_NAME: Record<Locale, string> = { et: "Eesti", en: "Inglise", ru: "Vene" };
const LANG_SHORT: Record<Locale, string> = { et: "eesti", en: "inglise", ru: "vene" };
/** A level in words: "5, kõige intensiivsem". */
const levelWord = (n: number) => INTENSITY_LABEL[n]?.replace(" · ", ", ") ?? String(n);

// Under 900 px the table never offers all three languages side by side (phone-pass 3.7); the phone layout (767 px, as
// admin.module.css and phone-layout.ts) shows the cards as blocks.
const NARROW = "(max-width: 899px)";
const onNarrow = (fn: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", fn);
  return () => m.removeEventListener("change", fn);
};
const useNarrow = () =>
  useSyncExternalStore(
    onNarrow,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
const onPhone = () => window.matchMedia("(max-width: 767px)").matches;

/** The parts of a card on screen, top to bottom. */
const partsShown = (t: CardType): CellField[] => (t === "choice" || hasOptionalPair(t) ? ["body", "optionA", "optionB"] : ["body"]);
/**
 * The parts in Enter order: a choice starts at A (its lead-in is optional, reached with the mouse or Shift+Tab); a deed
 * card is its task (its two options are optional, reached with a tap).
 */
const partsEnter = (t: CardType): CellField[] => (t === "choice" ? ["optionA", "optionB"] : isDeedType(t) ? ["body"] : partsShown(t));
const partLabel = (t: CardType, f: CellField) =>
  t === "choice"
    ? { body: "Sissejuhatus (valikuline)", optionA: "A", optionB: "B" }[f]
    : t === "guess"
      ? { body: "Küsimus", optionA: "Vastus A", optionB: "Vastus B" }[f]
      : isDeedType(t)
        ? { body: "Ülesanne", optionA: "Teeb ise (valikuline)", optionB: "Laseb partneril (valikuline)" }[f]
        : null;

const clean = (v: string | undefined) => (v ?? "").replace(/\r\n?/g, "\n").trim();
const fromCard = (c: StoredCard): Row => ({
  key: c.id,
  id: c.id,
  type: c.type,
  level: c.level,
  texts: { body: { ...c.body }, optionA: { ...c.optionA }, optionB: { ...c.optionB } },
  saved: { type: c.type, level: c.level, texts: { body: c.body, optionA: c.optionA, optionB: c.optionB } },
  status: "idle",
  errors: {},
  attempts: 0,
});
let newRowNo = 0;
const emptyRow = (type: CardType, level: number): Row => ({
  key: `new-${++newRowNo}`,
  id: null,
  type,
  level,
  texts: { body: {}, optionA: {}, optionB: {} },
  saved: null,
  status: "idle",
  errors: {},
  attempts: 0,
});

const hasText = (r: Row) => (["body", "optionA", "optionB"] as const).some((f) => LOCALES.some((l) => clean(r.texts[f][l])));
/** A row that holds a whole card: what the server will take. */
function isWhole(r: Row) {
  const et = (f: CellField) => !!clean(r.texts[f].et);
  if (r.type === "choice") return et("optionA") && et("optionB");
  if (hasOptionalPair(r.type)) return et("body") && et("optionA") === et("optionB");
  return et("body");
}
/** The parts a language needs to count as there (the language meters, "Tõlge puudu"). */
function needs(r: { type: CardType; texts: Texts }): CellField[] {
  if (r.type === "choice") return ["optionA", "optionB"];
  if (hasOptionalPair(r.type) && clean(r.texts.optionA.et)) return ["body", "optionA", "optionB"];
  return ["body"];
}
const langDone = (r: Row, l: Locale) => needs(r).every((f) => !!clean(r.texts[f][l]));

type Cell = { field: CellField; locale: Locale; value: string };
function changes(r: Row): { type?: CardType; level?: number; cells: Cell[] } | null {
  const s = r.saved;
  const cells: Cell[] = [];
  for (const field of ["body", "optionA", "optionB"] as const)
    for (const locale of LOCALES) if (clean(r.texts[field][locale]) !== clean(s?.texts[field][locale])) cells.push({ field, locale, value: clean(r.texts[field][locale]) });
  const type = s && r.type !== s.type ? r.type : undefined;
  const level = s && r.level !== s.level ? r.level : undefined;
  return cells.length || type || level ? { type, level, cells } : null;
}
const allCells = (r: Row): Cell[] =>
  (["body", "optionA", "optionB"] as const).flatMap((field) => LOCALES.flatMap((locale) => (clean(r.texts[field][locale]) ? [{ field, locale, value: clean(r.texts[field][locale]) }] : [])));

// ------------------------------------------------------------ kept on the device

type KeptCard = { id: string | null; type: CardType; level: number; texts: Texts };
const KEPT_SIG = "cards";
const KEPT_AT = new Intl.DateTimeFormat("et-EE", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });

/** The rows whose changes the server does not have: a card's edits, a new card's text. */
const unsentRows = (list: Row[]) => list.filter((r) => (r.id ? !!changes(r) : hasText(r)));
const keptOf = (r: Row): KeptCard => ({ id: r.id, type: r.type, level: r.level, texts: r.texts });

const isI18n = (v: unknown): v is I18n => !!v && typeof v === "object" && Object.values(v).every((x) => typeof x === "string");
function asKept(raw: string, types: CardType[]): KeptCard | null {
  try {
    const c = JSON.parse(raw) as Partial<KeptCard>;
    const t = c.texts;
    if (!t || !isI18n(t.body) || !isI18n(t.optionA) || !isI18n(t.optionB)) return null;
    if (typeof c.level !== "number" || c.level < 1 || c.level > 5) return null;
    return { id: typeof c.id === "string" ? c.id : null, type: types.includes(c.type as CardType) ? (c.type as CardType) : types[0], level: c.level, texts: t };
  } catch {
    return null;
  }
}

const isRedirect = (e: unknown) => !!e && typeof e === "object" && "digest" in e && String((e as { digest: unknown }).digest).startsWith("NEXT_REDIRECT");

type View = "all" | Locale;
type Toast = { id: number; text: string; undo?: () => void; until: number } | null;

export function CardTable({ packId, types, typeLabels, cards }: { packId: string; types: CardType[]; typeLabels: Record<string, string>; cards: StoredCard[] }) {
  const firstType = types[0] ?? "question";
  // the first empty row has a fixed key: the server and the browser draw it the same (the counter differs between them)
  const [rows, setRows] = useState<Row[]>(() => [...cards.map(fromCard), { ...emptyRow(firstType, cards.at(-1)?.level ?? 1), key: "new-0" }]);
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);

  // The page was rendered again with other cards (bulk paste, another window): take them, unless something is waiting here.
  const [serverCards, setServerCards] = useState(cards);
  if (cards !== serverCards) {
    setServerCards(cards);
    const quiet = rows.every((r) => r.status === "idle") && !hasText(rows.at(-1)!);
    // the empty last row keeps its key, so a focus in it stays
    if (quiet) setRows([...cards.map(fromCard), { ...emptyRow(firstType, cards.at(-1)?.level ?? 1), key: rows.at(-1)!.key }]);
  }

  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const inFlight = useRef(new Set<string>());
  const again = useRef(new Set<string>());
  const savingSince = useRef(0);
  const lastSaved = useRef(0);
  const focusNext = useRef<{ key: string; field: CellField; lang: Locale } | null>(null);
  const [toast, setToast] = useState<Toast>(null);
  const [filter, setFilter] = useState<"all" | "missing">("all");
  const [view, setView] = useState<View | null>(null);
  /** the card open in the phone's sheet */
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [width, setWidth] = useState(1200);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [overKey, setOverKey] = useState<string | null>(null);
  const hub = useSaveHub();
  const hubId = useId();
  /** cards kept on this device from an earlier visit, offered back */
  const [kept, setKept] = useState<{ at: number; cards: KeptCard[] } | null>(null);
  const offered = useRef<KeptCard[]>([]);
  const storeKey = `/admin/packs/${packId}|cards`;

  const commit = (next: Row[]) => {
    rowsRef.current = next;
    setRows(next);
  };
  // a change that moves, adds or removes cards: they glide to their new places (motion.ts)
  const snap = useFlip(wrapRef);
  const reorder = (next: Row[]) => {
    snap();
    commit(next);
  };
  const update = (key: string, fn: (r: Row) => Row) => commit(rowsRef.current.map((r) => (r.key === key ? fn(r) : r)));
  const clearTimer = (key: string) => {
    const t = timers.current.get(key);
    if (t) clearTimeout(t);
    timers.current.delete(key);
  };
  const schedule = (key: string, ms: number) => {
    clearTimer(key);
    timers.current.set(
      key,
      setTimeout(() => void save(key), ms),
    );
  };

  /** Keeps an empty row at the end (after a new card was sent off). */
  const ensureEmptyLast = () => {
    const list = rowsRef.current;
    const last = list.at(-1);
    if (last && !last.id && !hasText(last) && !inFlight.current.has(last.key)) return last.key;
    const level = [...list].reverse().find((r) => r.id || hasText(r))?.level ?? 1;
    const row = emptyRow(firstType, level);
    commit([...list, row]);
    return row.key;
  };

  async function save(key: string) {
    clearTimer(key);
    if (inFlight.current.has(key)) {
      again.current.add(key);
      return;
    }
    const row = rowsRef.current.find((r) => r.key === key);
    if (!row) return;
    const creating = !row.id;
    if (creating && (!hasText(row) || !isWhole(row))) {
      // not a whole card yet: it waits on the screen ("Täida A ja B")
      if (hasText(row) && row.status !== "dirty") update(key, (r) => ({ ...r, status: "dirty" }));
      return;
    }
    const patch = creating ? null : changes(row);
    if (!creating && !patch) {
      if (row.status !== "idle") update(key, (r) => ({ ...r, status: "idle", errors: {} }));
      return;
    }
    inFlight.current.add(key);
    savingSince.current = Date.now();
    update(key, (r) => ({ ...r, status: "saving" }));
    if (creating) ensureEmptyLast();

    let res: Awaited<ReturnType<typeof patchCardAction>> | null = null;
    let lost: "session" | "offline" | "failed" | null = null;
    try {
      res = creating ? await createCardAction(packId, { type: row.type, level: row.level, cells: allCells(row) }, null) : await patchCardAction(packId, row.id!, patch!);
    } catch (e) {
      lost = isRedirect(e) ? "session" : navigator.onLine ? "failed" : "offline";
    }
    inFlight.current.delete(key);
    const now = rowsRef.current.find((r) => r.key === key);
    if (!now) return; // deleted meanwhile

    if (lost || (res && !res.ok && res.retry)) {
      const attempts = now.attempts + 1;
      update(key, (r) => ({ ...r, status: lost === "offline" ? "offline" : "failed", session: lost === "session", attempts }));
      if (lost !== "session") schedule(key, RETRY_MS[Math.min(attempts - 1, RETRY_MS.length - 1)]);
      return;
    }
    if (!res!.ok) {
      update(key, (r) => ({ ...r, status: "invalid", errors: (res as { errors: Record<string, string> }).errors, attempts: 0 }));
      return;
    }
    const card = (res as { value: StoredCard }).value;
    lastSaved.current = Date.now();
    update(key, (r) => {
      const next: Row = {
        ...r,
        id: card.id,
        saved: { type: card.type, level: card.level, texts: { body: card.body, optionA: card.optionA, optionB: card.optionB } },
        errors: {},
        attempts: 0,
        session: false,
      };
      return { ...next, status: changes(next) ? "dirty" : "idle" };
    });
    const after = rowsRef.current.find((r) => r.key === key);
    if (again.current.delete(key) || (after && changes(after))) schedule(key, 250);
  }

  // ------------------------------------------------------------ edits

  const edit = (key: string, field: CellField, lang: Locale, value: string) => {
    update(key, (r) => ({ ...r, texts: { ...r.texts, [field]: { ...r.texts[field], [lang]: value } }, status: r.status === "saving" ? "saving" : "dirty" }));
    if (inFlight.current.has(key)) again.current.add(key);
    schedule(key, DEBOUNCE_MS);
  };
  const setLevel = (key: string, level: number) => {
    update(key, (r) => ({ ...r, level }));
    const row = rowsRef.current.find((r) => r.key === key);
    if (row?.id) void save(key);
  };
  /** A whole card from the phone's composer: it goes into the empty last row and is made at once. */
  const addCard = (type: CardType, level: number, et: Partial<Record<CellField, string>>) => {
    const key = ensureEmptyLast();
    const texts: Texts = { body: { et: et.body ?? "" }, optionA: { et: et.optionA ?? "" }, optionB: { et: et.optionB ?? "" } };
    update(key, (r) => ({ ...r, type, level, texts, status: "dirty" }));
    void save(key);
    // the new card comes into view above the composer
    requestAnimationFrame(() => wrapRef.current?.querySelector(`[data-flip="${key}"]`)?.scrollIntoView({ block: "nearest" }));
  };
  const toggleType = (key: string) => {
    if (types.length < 2) return;
    update(key, (r) => ({ ...r, type: types[(types.indexOf(r.type) + 1) % types.length], errors: {} }));
    const row = rowsRef.current.find((r) => r.key === key);
    if (row?.id) void save(key);
  };

  const focusCell = (key: string, field: CellField, lang: Locale) => {
    // a phone's blocks have no fields: a card is written in its sheet
    if (onPhone()) return;
    const el = wrapRef.current?.querySelector<HTMLTextAreaElement>(`textarea[data-cell="${key}|${field}|${lang}"]`);
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    } else focusNext.current = { key, field, lang };
  };
  // a row that is not on screen yet (just added) gets the focus after it is drawn
  useEffect(() => {
    const f = focusNext.current;
    if (!f) return;
    const el = wrapRef.current?.querySelector<HTMLTextAreaElement>(`textarea[data-cell="${f.key}|${f.field}|${f.lang}"]`);
    if (el) {
      focusNext.current = null;
      el.focus();
      el.scrollIntoView({ block: "nearest" });
    }
  }, [rows]);

  const rowIndex = (key: string) => rowsRef.current.findIndex((r) => r.key === key);
  const firstPart = (r: Row, lang: Locale): CellField => (lang === "et" ? partsEnter(r.type)[0] : partsShown(r.type).find((f) => f !== "body" || r.type !== "choice") ?? "body");

  const onEnter = (key: string, field: CellField, lang: Locale) => {
    const row = rowsRef.current.find((r) => r.key === key)!;
    const order = partsEnter(row.type);
    const i = order.indexOf(field);
    if (i >= 0 && i < order.length - 1) return focusCell(key, order[i + 1], lang);
    if (!row.id && (!hasText(row) || !isWhole(row))) {
      if (hasText(row)) update(key, (r) => ({ ...r, status: "dirty" }));
      return;
    }
    void save(key);
    const list = rowsRef.current;
    const next = list[rowIndex(key) + 1] ?? list.at(-1)!;
    focusCell(next.key, firstPart(next, lang), lang);
  };

  const move = (key: string, to: number) => {
    const list = rowsRef.current;
    const row = list.find((r) => r.key === key);
    if (!row?.id) return;
    const storedRows = list.filter((r) => r.id);
    const rest = list.filter((r) => !r.id);
    const from = storedRows.indexOf(row);
    const target = Math.max(0, Math.min(storedRows.length - 1, to));
    if (from === target) return;
    const before = list;
    const order = [...storedRows];
    order.splice(from, 1);
    order.splice(target, 0, row);
    reorder([...order, ...rest]);
    void moveCardToAction(packId, row.id, target)
      .then((r) => {
        if (!r.ok) throw new Error();
      })
      .catch(() => {
        reorder(before);
        showToast("Järjekorda ei õnnestunud muuta. Proovi uuesti.");
      });
  };

  const remove = (key: string) => {
    const list = rowsRef.current;
    const i = list.findIndex((r) => r.key === key);
    const row = list[i];
    if (!row) return;
    clearTimer(key);
    if (!row.id) {
      // a card not made yet: the last row is emptied, another one is dropped
      if (i === list.length - 1) update(key, (r) => ({ ...r, texts: { body: {}, optionA: {}, optionB: {} }, status: "idle", errors: {} }));
      else reorder(list.filter((r) => r.key !== key));
      return;
    }
    const no = list.filter((r) => r.id).indexOf(row) + 1;
    const snapshot: StoredCard = {
      id: row.id,
      type: row.saved?.type ?? row.type,
      level: row.saved?.level ?? row.level,
      position: no - 1,
      body: row.saved?.texts.body ?? {},
      optionA: row.saved?.texts.optionA ?? {},
      optionB: row.saved?.texts.optionB ?? {},
    };
    reorder(list.filter((r) => r.key !== key));
    const neighbour = rowsRef.current[Math.min(i, rowsRef.current.length - 1)];
    if (neighbour) focusCell(neighbour.key, firstPart(neighbour, "et"), "et");
    const gone = removeCardAction(packId, row.id).then((r) => {
      if (!r.ok) throw new Error();
    });
    gone.catch(() => {
      reorder(insertAt(rowsRef.current, i, fromCard(snapshot)));
      showToast("Kustutamine ei õnnestunud.");
    });
    showToast(`Kaart ${no} kustutatud`, async () => {
      await gone.catch(() => undefined);
      const r = await restoreCardAction(packId, snapshot).catch(() => null);
      if (r?.ok) reorder(insertAt(rowsRef.current, Math.min(i, rowsRef.current.filter((x) => x.id).length), fromCard(r.value)));
      else showToast("Tagasi võtmine ei õnnestunud.");
    });
  };

  const duplicate = async (key: string) => {
    const row = rowsRef.current.find((r) => r.key === key);
    if (!row?.id) return;
    const r = await duplicateCardAction(packId, row.id).catch(() => null);
    if (!r?.ok) return showToast("Dubleerimine ei õnnestunud.");
    const copy = fromCard(r.value);
    reorder(insertAt(rowsRef.current, rowIndex(key) + 1, copy));
    focusCell(copy.key, firstPart(copy, "et"), "et");
  };

  // ------------------------------------------------------------ kept on the device (docs/design/admin.md 2.5)

  /** Keeps what the server does not have yet (and what is still offered back) on this device. */
  const keepOnDevice = () => {
    const now = unsentRows(rowsRef.current).map(keptOf);
    const earlier = offered.current.filter((c) => !c.id || !now.some((n) => n.id === c.id));
    const all = [...earlier, ...now];
    if (all.length) keepUnsaved(storeKey, { at: Date.now(), sig: KEPT_SIG, entries: all.map((c, i) => [String(i), JSON.stringify(c)]) });
  };

  // Cards kept from an earlier visit are offered back, those the server has since taken left out.
  useEffect(() => {
    const found = readUnsaved(storeKey, KEPT_SIG);
    if (!found) return;
    const stored = new Map(cards.map((c) => [c.id, c]));
    const list = found.entries.flatMap(([, v]) => {
      const c = asKept(v, types);
      if (!c) return [];
      if (!c.id) return [c];
      const s = stored.get(c.id);
      return s && changes({ ...fromCard(s), type: c.type, level: c.level, texts: c.texts }) ? [c] : [];
    });
    if (!list.length) return dropUnsaved(storeKey);
    offered.current = list;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device's storage is known only in the browser
    setKept({ at: found.at, cards: list });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with the cards the page came with
  }, []);

  // all sent: nothing to keep; a save that failed: kept at once (the tab may be closed next)
  useEffect(() => {
    if (!unsentRows(rows).length) {
      if (!offered.current.length) dropUnsaved(storeKey);
    } else if (rows.some((r) => r.status === "failed" || r.status === "offline")) keepOnDevice();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keepOnDevice reads refs only
  }, [rows, storeKey]);

  const restoreKept = () => {
    if (!kept) return;
    let list = rowsRef.current;
    for (const c of kept.cards) {
      if (c.id) list = list.map((r) => (r.id === c.id ? { ...r, type: c.type, level: c.level, texts: c.texts, status: "dirty" as const } : r));
      else {
        const last = list.at(-1);
        const at = last && !last.id && !hasText(last) ? list.length - 1 : list.length;
        list = insertAt(list, at, { ...emptyRow(c.type, c.level), texts: c.texts, status: "dirty" });
      }
    }
    commit(list);
    ensureEmptyLast();
    offered.current = [];
    setKept(null);
    for (const r of rowsRef.current) if (r.status === "dirty") void save(r.key);
  };
  const discardKept = () => {
    offered.current = [];
    dropUnsaved(storeKey);
    setKept(null);
  };

  // ------------------------------------------------------------ the toast (undo)

  const toastSeq = useRef(0);
  const showToast = (text: string, undo?: () => void) => setToast({ id: ++toastSeq.current, text, undo, until: Date.now() + UNDO_MS });
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast((x) => (x?.id === toast.id ? null : x)), Math.max(0, toast.until - Date.now()));
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (toast.undo && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        toast.undo();
        setToast(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [toast]);

  // ------------------------------------------------------------ the admin's one status, leaving the page

  useEffect(() => {
    if (!hub) return;
    const of = (s: Status) => rows.filter((r) => r.status === s);
    const failed = of("failed");
    const kind = failed.length ? "failed" : of("offline").length ? "offline" : of("invalid").length ? "invalid" : of("saving").length ? "saving" : of("dirty").some((r) => r.id || isWhole(r)) ? "dirty" : lastSaved.current ? "saved" : "clean";
    hub.set(hubId, {
      kind,
      at: kind === "saving" ? savingSince.current : lastSaved.current,
      session: failed.some((r) => r.session),
      attempts: Math.max(0, ...failed.map((r) => r.attempts)),
      el: wrapRef.current,
      retry: () => {
        for (const r of rowsRef.current) if (r.status === "failed" || r.status === "offline") void save(r.key);
      },
      flush: () => {
        for (const key of [...timers.current.keys()]) void save(key);
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- save reads refs only
  }, [hub, hubId, rows]);
  useEffect(() => () => hub?.remove(hubId), [hub, hubId]);

  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      keepOnDevice();
      if (rowsRef.current.some((r) => r.status !== "idle" && r.status !== "invalid" && (r.id || isWhole(r)))) e.preventDefault();
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") keepOnDevice();
    };
    const onOnline = () => {
      for (const r of rowsRef.current) if (r.status === "offline" || r.status === "failed") void save(r.key);
    };
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    const pending = timers.current;
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("online", onOnline);
      document.removeEventListener("visibilitychange", onHide);
      // kept in case the last sends below do not arrive; the next visit leaves out what the server has
      keepOnDevice();
      // leaving with changes waiting (a link was followed): send them on the way out
      for (const key of [...pending.keys()]) {
        clearTimeout(pending.get(key));
        const r = rowsRef.current.find((x) => x.key === key);
        const patch = r?.id ? changes(r) : null;
        if (r?.id && patch) void patchCardAction(packId, r.id, patch).catch(() => {});
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once; reads refs
  }, []);

  // ------------------------------------------------------------ layout: which languages show

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  // A link to one card (#kaart-<id>: "Ava kaart" on the overview, search everywhere): its first missing translation gets
  // the focus, that language shown; a card with every language gets its Estonian text focused.
  useEffect(() => {
    let raf = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    const open = () => {
      const m = /^#kaart-([\w-]+)$/.exec(window.location.hash);
      const row = m ? rowsRef.current.find((r) => r.id === m[1]) : undefined;
      if (!row) return;
      // a phone opens the card's sheet, its three languages under each other
      if (onPhone()) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => setOpenKey(row.key));
        return;
      }
      const lang = (["en", "ru"] as const).find((l) => !langDone(row, l));
      const field = (lang && needs(row).find((f) => !clean(row.texts[f][lang]))) || needs(row)[0] || "body";
      cancelAnimationFrame(raf);
      clearTimeout(t);
      raf = requestAnimationFrame(() => {
        if (lang) setView(lang);
        t = setTimeout(() => {
          const el = wrapRef.current?.querySelector<HTMLTextAreaElement>(`textarea[data-cell="${row.key}|${field}|${lang ?? "et"}"]`);
          el?.focus();
          el?.scrollIntoView({ block: "center" });
        }, 80);
      });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => {
      window.removeEventListener("hashchange", open);
      cancelAnimationFrame(raf);
      clearTimeout(t);
    };
  }, []);

  const phone = width < 640;
  const composer = usePhoneLayout();
  const narrow = useNarrow();
  const picked: View = view ?? (phone ? "et" : width >= 1100 ? "all" : "en");
  const shown: View = narrow && picked === "all" ? (phone ? "et" : "en") : picked;
  // "Nii näeb mängija" in the inspector (card-preview.ts): the cards as typed, the one in focus, the language picked
  useEffect(() => {
    cardPreview.cards(
      packId,
      rows.filter(hasText).map((r) => ({ key: r.key, type: r.type, level: r.level, body: r.texts.body, optionA: r.texts.optionA, optionB: r.texts.optionB })),
    );
  }, [packId, rows]);
  useEffect(() => {
    const onFocus = (e: FocusEvent) => {
      const mark = (e.target as Element | null)?.closest?.("[data-cell], [data-preview]");
      const [key, ...rest] = (mark?.getAttribute("data-cell") ?? mark?.getAttribute("data-preview") ?? "").split("|");
      const lang = rest.at(-1);
      if (key && lang && (LOCALES as readonly string[]).includes(lang)) cardPreview.show(packId, key, lang as Locale);
    };
    document.addEventListener("focusin", onFocus);
    return () => document.removeEventListener("focusin", onFocus);
  }, [packId]);
  useEffect(() => {
    if (view && view !== "all") cardPreview.lang(packId, view);
  }, [packId, view]);
  const langs: Locale[] = phone ? [shown === "all" ? "et" : shown] : shown === "all" ? [...LOCALES] : shown === "et" ? ["et"] : ["et", shown];

  const storedRows = rows.filter((r) => r.id);
  // the page head's "N kaarti" follows the table (card-count.tsx)
  const storedCount = storedRows.length;
  useEffect(() => publishCardCount(packId, storedCount), [packId, storedCount]);
  useEffect(() => () => publishCardCount(packId, null), [packId]);
  const missing = storedRows.filter((r) => !langDone(r, "en") || !langDone(r, "ru"));
  const emptyLast = rows.at(-1)!;
  // with the composer, the empty last row is not shown (the composer writes into it)
  const hideLast = composer && !emptyLast.id && !hasText(emptyLast);
  const visible = (filter === "missing" ? rows.filter((r) => !r.id || missing.includes(r)) : rows).filter((r) => !(hideLast && r === emptyLast));
  const levels = useMemo(() => {
    const m = new Map<number, number>();
    for (const r of rows) if (r.id) m.set(r.level, (m.get(r.level) ?? 0) + 1);
    return [...m.entries()].sort(([a], [b]) => a - b);
  }, [rows]);

  // stable handlers for the memoised rows (they read everything through refs)
  const api = useRef<RowApi>(null!);
  api.current = { edit, setLevel, toggleType, onEnter, move, remove, duplicate, save, focusCell, rowsRef, setDragKey, setOverKey };
  const handlers = useMemo<RowApi>(
    () => ({
      edit: (...a) => api.current.edit(...a),
      setLevel: (...a) => api.current.setLevel(...a),
      toggleType: (...a) => api.current.toggleType(...a),
      onEnter: (...a) => api.current.onEnter(...a),
      move: (...a) => api.current.move(...a),
      remove: (...a) => api.current.remove(...a),
      duplicate: (...a) => api.current.duplicate(...a),
      save: (...a) => api.current.save(...a),
      focusCell: (...a) => api.current.focusCell(...a),
      rowsRef,
      setDragKey: (k) => api.current.setDragKey(k),
      setOverKey: (k) => api.current.setOverKey(k),
    }),
    [],
  );
  // a phone's blocks move by their grip (phone-pass 3.7)
  const blockDrag = useBlockDrag(wrapRef, handlers.move);

  const viewOptions: [View, string][] =
    phone || narrow
      ? LOCALES.map((l) => [l, l.toUpperCase()])
      : [
          ["et", "ET"],
          ["en", "EN"],
          ["ru", "RU"],
          ["all", "Kõik"],
        ];

  return (
    <div className={styles.wrap} ref={wrapRef}>
      {kept ? (
        <div className={desk.kept} role="status">
          <span>
            Selles seadmes on {kept.cards.length === 1 ? "ühe kaardi" : `${kept.cards.length} kaardi`} muudatused, mis ei jõudnud salvestuda ({KEPT_AT.format(kept.at)}).
          </span>
          <button type="button" className="sg-btn sg-btn--primary sg-btn--sm" onClick={restoreKept}>
            Taasta ja salvesta
          </button>
          <button type="button" className="sg-btn sg-btn--ghost sg-btn--sm" onClick={discardKept}>
            Loobu
          </button>
        </div>
      ) : null}
      <div className={styles.tools}>
        <span className={styles.chips} role="group" aria-label="Näita">
          <button type="button" className={styles.chip} aria-pressed={filter === "all"} onClick={() => setFilter("all")}>
            Kõik <b>{storedRows.length}</b>
          </button>
          <button type="button" className={styles.chip} aria-pressed={filter === "missing"} onClick={() => setFilter("missing")} disabled={!missing.length && filter !== "missing"}>
            Tõlge puudu <b>{missing.length}</b>
          </button>
        </span>
        <span className={`${desk.seg} ${styles.langSeg}`} role="group" aria-label="Keeled tabelis">
          {viewOptions.map(([v, label]) => {
            // a phone marks a language that some card still misses
            const gaps = composer && v !== "all" ? storedRows.filter((r) => !langDone(r, v)).length : 0;
            return (
              <button
                key={v}
                type="button"
                aria-pressed={shown === v || (phone && langs[0] === v)}
                onClick={() => setView(v)}
                data-miss={gaps > 0 || undefined}
                aria-label={gaps ? `${label}, ${gaps} ${gaps === 1 ? "tõlge puudub" : "tõlget puudub"}` : undefined}
                title={v === "all" ? "Kõik kolm keelt kõrvuti" : v === "et" ? "Ainult eesti" : `Eesti ja ${LANG_SHORT[v as Locale]}`}
              >
                {label}
              </button>
            );
          })}
        </span>
      </div>

      {composer ? (
        <div className={styles.blocks}>
          {visible.map((r) => (
            <CardBlock
              key={r.key}
              row={r}
              no={r.id ? storedRows.indexOf(r) + 1 : null}
              lang={langs[0]}
              typeLabel={types.length > 1 ? typeLabels[r.type] : null}
              onOpen={setOpenKey}
              drag={r.id && filter === "all" && storedRows.length > 1 ? blockDrag : null}
            />
          ))}
          {filter === "missing" && !missing.length ? <p className={styles.none}>Kõigil kaartidel on kõik tõlked olemas.</p> : null}
          {hideLast && !storedRows.length && filter === "all" ? <p className={styles.none}>Kaarte veel pole. Kirjuta esimene all olevasse välja.</p> : null}
        </div>
      ) : (
        <div className={styles.table} style={{ "--langs": langs.length } as CSSProperties} data-phone={phone || undefined} data-two={types.length > 1 || undefined}>
          <div className={styles.head} aria-hidden="true">
            <span />
            <span className={styles.no}>#</span>
            <span>Tase</span>
            {langs.map((l) => {
              const done = storedRows.filter((r) => langDone(r, l)).length;
              return (
                <span key={l} data-part={done < storedRows.length || undefined}>
                  {LANG_NAME[l]} · {done}/{storedRows.length}
                </span>
              );
            })}
            <span />
          </div>
          {visible.map((r) => (
            <CardRow
              key={r.key}
              row={r}
              no={r.id ? storedRows.indexOf(r) + 1 : null}
              isLast={r === rows.at(-1)}
              langs={langs}
              phone={phone}
              types={types}
              typeLabels={typeLabels}
              fit={Math.round(width / 40)}
              dragging={dragKey === r.key}
              over={overKey === r.key && dragKey !== r.key}
              api={handlers}
            />
          ))}
          {filter === "missing" && !missing.length ? <p className={styles.none}>Kõigil kaartidel on kõik tõlked olemas.</p> : null}
          {hideLast && !storedRows.length && filter === "all" ? <p className={styles.none}>Kaarte veel pole. Kirjuta esimene all olevasse välja.</p> : null}
        </div>
      )}

      <div className={styles.keys}>
        {/* shortcuts for those who want them, folded away; a touch screen has no keyboard to use them with */}
        <details className={styles.keyHelp}>
          <summary>Kiirklahvid</summary>
          <kbd>Enter</kbd> järgmine rida · <kbd>Shift</kbd>+<kbd>Enter</kbd> reavahetus · <kbd>Alt</kbd>+<kbd>1</kbd>…<kbd>5</kbd> tase · <kbd>Alt</kbd>+<kbd>↑</kbd>
          <kbd>↓</kbd> liiguta · <kbd>Ctrl</kbd>+<kbd>D</kbd> dubleeri · <kbd>Ctrl</kbd>+<kbd>⌫</kbd> kustuta
          {types.length > 1 ? (
            <>
              {" "}
              · <kbd>Alt</kbd>+<kbd>T</kbd> tüüp
            </>
          ) : null}
        </details>
        <span className={styles.levels}>{levels.map(([l, n]) => `tase ${l}: ${n}`).join(" · ")}</span>
      </div>

      {composer ? (
        <CardComposer types={types} typeLabels={typeLabels} level={[...rows].reverse().find((r) => r.id)?.level ?? 1} watch={wrapRef} onAdd={addCard} />
      ) : null}
      {composer ? (
        <CardSheet
          row={rows.find((r) => r.key === openKey) ?? null}
          no={(key) => storedRows.findIndex((r) => r.key === key) + 1 || null}
          order={visible.map((r) => r.key)}
          types={types}
          typeLabels={typeLabels}
          api={handlers}
          onGo={setOpenKey}
          onClose={() => setOpenKey(null)}
        />
      ) : null}

      {toast ? (
        <div className={styles.toast} role="status" key={toast.id} style={{ "--undo-ms": `${UNDO_MS}ms` } as CSSProperties}>
          <span>{toast.text}</span>
          {toast.undo ? (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
            >
              Võta tagasi
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function insertAt<T>(list: T[], i: number, item: T): T[] {
  const copy = [...list];
  copy.splice(Math.max(0, Math.min(i, copy.length)), 0, item);
  return copy;
}

type RowApi = {
  edit: (key: string, field: CellField, lang: Locale, value: string) => void;
  setLevel: (key: string, level: number) => void;
  toggleType: (key: string) => void;
  onEnter: (key: string, field: CellField, lang: Locale) => void;
  move: (key: string, to: number) => void;
  remove: (key: string) => void;
  duplicate: (key: string) => void | Promise<void>;
  save: (key: string) => void | Promise<void>;
  focusCell: (key: string, field: CellField, lang: Locale) => void;
  rowsRef: { current: Row[] };
  setDragKey: (key: string | null) => void;
  setOverKey: (key: string | null) => void;
};

const CardRow = memo(function CardRow({
  row,
  no,
  isLast,
  langs,
  phone,
  types,
  typeLabels,
  fit,
  dragging,
  over,
  api,
}: {
  row: Row;
  no: number | null;
  isLast: boolean;
  langs: Locale[];
  phone: boolean;
  types: CardType[];
  typeLabels: Record<string, string>;
  /** the table width in steps: the cells measure their height again when it changes */
  fit: number;
  dragging: boolean;
  over: boolean;
  api: RowApi;
}) {
  const [grab, setGrab] = useState(false);
  const self = useRef<HTMLDivElement>(null);
  // cells grow with their text
  useLayoutEffect(() => {
    for (const ta of self.current?.querySelectorAll("textarea") ?? []) {
      ta.style.height = "auto";
      ta.style.height = `${ta.scrollHeight}px`;
    }
  }, [row.texts, row.type, langs, fit]);
  const stored = () => api.rowsRef.current.filter((r) => r.id);
  const indexOf = () => stored().findIndex((r) => r.key === row.key);

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>, field: CellField, lang: Locale) => {
    const mod = e.ctrlKey || e.metaKey;
    if (e.key === "Enter" && !e.shiftKey && !e.altKey && !mod && !e.nativeEvent.isComposing) {
      e.preventDefault();
      return api.onEnter(row.key, field, lang);
    }
    if (e.altKey && /^Digit[1-5]$/.test(e.code)) {
      e.preventDefault();
      return api.setLevel(row.key, Number(e.code.slice(5)));
    }
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      e.preventDefault();
      return api.move(row.key, indexOf() + (e.key === "ArrowUp" ? -1 : 1));
    }
    if (e.altKey && e.code === "KeyT") {
      e.preventDefault();
      return api.toggleType(row.key);
    }
    if (mod && e.key === "Backspace") {
      e.preventDefault();
      return api.remove(row.key);
    }
    if (mod && e.key.toLowerCase() === "d") {
      e.preventDefault();
      return void api.duplicate(row.key);
    }
    if (!e.altKey && !mod && !e.shiftKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      const ta = e.currentTarget;
      const up = e.key === "ArrowUp";
      const atEdge = up ? !ta.value.slice(0, ta.selectionStart).includes("\n") : !ta.value.slice(ta.selectionEnd).includes("\n");
      if (!atEdge) return;
      const list = api.rowsRef.current;
      const i = list.findIndex((r) => r.key === row.key);
      const target = list[i + (up ? -1 : 1)];
      if (!target) return;
      e.preventDefault();
      const parts = partsShown(target.type);
      api.focusCell(target.key, parts.includes(field) ? field : parts[0], lang);
    }
  };

  const error = (f: CellField, l: Locale) => row.errors[`${f}.${l}`];
  const note = noteOf(row);
  const label = no ? `Kaart ${no}` : "Uus kaart";
  const twoTypes = types.length > 1;

  return (
    <div
      ref={self}
      className={styles.row}
      data-flip={row.key}
      data-status={row.status}
      data-new={!row.id || undefined}
      data-dragging={dragging || undefined}
      data-over={over || undefined}
      draggable={grab && !!row.id}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", row.key);
        api.setDragKey(row.key);
      }}
      onDragEnd={() => {
        setGrab(false);
        api.setDragKey(null);
        api.setOverKey(null);
      }}
      onDragOver={(e) => {
        if (!row.id) return;
        e.preventDefault();
        api.setOverKey(row.key);
      }}
      onDrop={(e) => {
        e.preventDefault();
        const from = e.dataTransfer.getData("text/plain");
        if (from && from !== row.key) api.move(from, indexOf());
        api.setDragKey(null);
        api.setOverKey(null);
      }}
      onBlur={(e) => {
        // leaving the row: send it now
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) void api.save(row.key);
      }}
    >
      <span className={styles.grip} title={row.id ? "Lohista, et liigutada" : undefined} onPointerDown={() => setGrab(true)} onPointerUp={() => setGrab(false)}>
        {row.id ? <Icon name="grip" size={16} /> : <Icon name="plus" size={14} />}
      </span>
      <span className={styles.no}>{no ?? ""}</span>
      <span className={styles.lv}>
        <select className={styles.level} value={row.level} aria-label={`${label}: tase`} onChange={(e) => api.setLevel(row.key, Number(e.target.value))}>
          {[1, 2, 3, 4, 5].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        {twoTypes ? (
          <button type="button" className={styles.type} data-alt={row.type !== types[0] || undefined} onClick={() => api.toggleType(row.key)} title="Vaheta tüüpi (Alt+T)">
            {typeLabels[row.type]}
          </button>
        ) : null}
      </span>
      {langs.map((l) => (
        <div key={l} className={styles.cell} data-lang={l}>
          {phone && l !== "et" && partsShown(row.type).some((f) => clean(row.texts[f].et)) ? (
            <small className={styles.etAbove}>{partsShown(row.type).map((f) => clean(row.texts[f].et)).filter(Boolean).join(" / ")}</small>
          ) : null}
          {partsShown(row.type).map((f) => {
            const value = row.texts[f][l] ?? "";
            const missing = !!row.id && l !== "et" && !clean(value) && (f !== "body" || row.type !== "choice") && !(hasOptionalPair(row.type) && f !== "body" && !clean(row.texts[f].et));
            const head = partLabel(row.type, f);
            return (
              <label key={f} className={styles.part} data-missing={missing || undefined} data-optional={(row.type === "choice" && f === "body") || (isDeedType(row.type) && f !== "body") || undefined}>
                {head ? <small>{head}</small> : null}
                <textarea
                  rows={1}
                  data-cell={`${row.key}|${f}|${l}`}
                  value={value}
                  aria-label={`${label}, ${LANG_SHORT[l]}${head ? `, ${head}` : ""}`}
                  aria-invalid={error(f, l) ? true : undefined}
                  placeholder={
                    isLast && l === "et" && f === partsEnter(row.type)[0] ? (row.type === "choice" ? "Variant A, siis Enter" : "Kirjuta uus kaart ja vajuta Enter") : missing ? "tõlge puudub" : undefined
                  }
                  maxLength={1000}
                  onChange={(e) => api.edit(row.key, f, l, e.target.value)}
                  onKeyDown={(e) => onKey(e, f, l)}
                />
                {error(f, l) ? <span className={styles.err}>{error(f, l)}</span> : null}
              </label>
            );
          })}
        </div>
      ))}
      <span className={styles.menu}>
        {row.id ? (
          <RowMenu
            label={label}
            twoTypes={twoTypes}
            onDuplicate={() => void api.duplicate(row.key)}
            onFirst={() => api.move(row.key, 0)}
            onLast={() => api.move(row.key, 1e6)}
            onType={() => api.toggleType(row.key)}
            onDelete={() => api.remove(row.key)}
          />
        ) : null}
      </span>
      {note ? (
        <p className={styles.rowNote} data-tone={note.tone}>
          {note.text}
        </p>
      ) : null}
    </div>
  );
});

/** What a card's row (or block) says under its text: an error, a card not whole yet, a save that did not go through. */
function noteOf(row: Row): { text: string; tone: "bad" | "warn" } | null {
  const rowError = row.errors._ ?? row.errors.type ?? row.errors.level;
  const waiting = !row.id && hasText(row) && !isWhole(row);
  if (!rowError && !waiting && row.status !== "failed" && row.status !== "offline") return null;
  return {
    tone: rowError || row.status === "failed" ? "bad" : "warn",
    text:
      rowError ??
      (row.status === "offline"
        ? "Ühendus puudub: salvestub, kui ühendus taastub."
        : row.status === "failed"
          ? row.session
            ? "Sessioon aegus: logi uues vahelehes sisse ja vajuta üleval „Proovi uuesti“."
            : "Ei salvestunud. Proovin uuesti…"
          : row.type === "choice"
            ? "Täida A ja B (eesti keeles): siis tekib kaart."
            : hasOptionalPair(row.type)
              ? isDeedType(row.type)
                ? "Anna mõlemad valikud või mitte kumbagi."
                : "Anna mõlemad vastused või mitte kumbagi."
              : "Kirjuta eestikeelne tekst: siis tekib kaart."),
  };
}

/** A card's text in one language, its parts joined. */
const textIn = (row: Row, l: Locale) =>
  partsShown(row.type)
    .map((f) => clean(row.texts[f][l]))
    .filter(Boolean)
    .join(" / ");

/**
 * A card on a phone (phone-pass 3.7): one block with its number, level, whether English and Russian are there, and its
 * text in the language chosen above the list. A tap opens the card's sheet.
 */
const CardBlock = memo(function CardBlock({
  row,
  no,
  lang,
  typeLabel,
  onOpen,
  drag,
}: {
  row: Row;
  no: number | null;
  lang: Locale;
  typeLabel: string | null;
  onOpen: (key: string) => void;
  /** set when the card can be moved: its grip drags it (or moves it with the arrow keys) */
  drag: BlockDrag | null;
}) {
  const missing = !!row.id && lang !== "et" && !langDone(row, lang);
  const et = textIn(row, "et");
  const note = noteOf(row);
  return (
    <div className={styles.blockWrap} data-flip={row.key} data-move={drag ? row.key : undefined}>
      {drag ? (
        <button
          type="button"
          className={styles.blockHandle}
          data-grip
          aria-label={`Liiguta kaarti ${no}: lohista või kasuta nooli üles ja alla`}
          onPointerDown={(e) => drag.start(e, row.key)}
          onKeyDown={(e) => drag.keys(e, row.key)}
        >
          <Icon name="grip" size={16} />
        </button>
      ) : null}
      <button type="button" className={styles.block} data-status={row.status} onClick={() => onOpen(row.key)}>
        <span className={styles.blockMeta}>
          {/* the grip's place: the grip itself is the button over it */}
          <span className={styles.blockGrip} aria-hidden="true" />
          <b className={styles.blockNo}>{no ?? "Uus"}</b>
          <span className={styles.blockLevel}>tase {row.level}</span>
          {typeLabel ? <span className={styles.blockType}>{typeLabel}</span> : null}
          <span className={styles.blockLangs}>
            {(["en", "ru"] as const).map((l) =>
              !row.id || langDone(row, l) ? (
                <span key={l}>{l.toUpperCase()} ✓</span>
              ) : (
                <span key={l} data-miss>
                  {l.toUpperCase()} puudub
                </span>
              ),
            )}
          </span>
        </span>
        {missing ? (
          <>
            <span className={styles.blockText} data-missing>
              {LANG_NAME[lang]} tõlge puudub
            </span>
            {et ? <span className={styles.blockEt}>{et}</span> : null}
          </>
        ) : (
          <span className={styles.blockText}>{textIn(row, lang) || et}</span>
        )}
        {note ? (
          <span className={styles.blockNote} data-tone={note.tone}>
            {note.text}
          </span>
        ) : null}
      </button>
    </div>
  );
});

const SAVE_WORD: Record<Status, string> = {
  idle: "Salvestatud",
  dirty: "Muudetud",
  saving: "Salvestan…",
  invalid: "Vaata üle",
  failed: "Ei salvestunud",
  offline: "Ühendus puudub",
};

/**
 * One card on a phone (phone-pass 3.8): a sheet with its level (1 to 5, with its word) and its text in Estonian,
 * English and Russian under each other, a missing translation marked on its label. Every field saves itself as in the
 * table; the head says so in words. At the bottom: delete (with undo), the previous and next card, done.
 */
function CardSheet({
  row,
  no,
  order,
  types,
  typeLabels,
  api,
  onGo,
  onClose,
}: {
  row: Row | null;
  no: (key: string) => number | null;
  order: string[];
  types: CardType[];
  typeLabels: Record<string, string>;
  api: RowApi;
  onGo: (key: string) => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const open = !!row;
  // the card stays drawn while the sheet slides away
  const [last, setLast] = useState(row);
  if (row && row !== last) setLast(row);
  const r = row ?? last;
  const close = () => {
    if (r) void api.save(r.key);
    onClose();
  };
  const drag = useSheetDrag(ref, close);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // another card: the sheet starts at its head
  const key = row?.key;
  useEffect(() => {
    if (key) ref.current?.scrollTo({ top: 0 });
  }, [key]);

  const go = (k: string | null) => {
    if (!k) return;
    if (r) void api.save(r.key);
    onGo(k);
  };
  const i = r ? order.indexOf(r.key) : -1;
  const prev = i > 0 ? order[i - 1] : null;
  const next = i >= 0 && i < order.length - 1 ? order[i + 1] : null;
  const n = r ? no(r.key) : null;
  const label = n ? `Kaart ${n}` : "Uus kaart";
  const note = r ? noteOf(r) : null;

  return (
    <dialog
      ref={ref}
      className={`${desk.sheet} ${desk.rowSheet} ${styles.cardSheet}`}
      aria-label={label}
      onClose={() => {
        if (open) close();
      }}
      onClick={(e) => {
        // a tap on the backdrop (the dialog itself, outside its content) closes it
        if (e.target === e.currentTarget) close();
      }}
    >
      {r ? (
        <div className={desk.sheetBody}>
          <div className={styles.sheetHead} {...drag}>
            <span className={desk.grab} aria-hidden="true" />
            <h2>{label}</h2>
            <span className={styles.sheetSave} data-status={r.status} role="status">
              {SAVE_WORD[r.status]}
            </span>
            <button type="button" className={desk.iconBtn} aria-label="Sulge" onClick={close}>
              <Icon name="x" size={16} />
            </button>
          </div>

          <div className={styles.sheetLevel}>
            <span className={desk.lbl} id={`${r.key}-lv`}>
              Tase
            </span>
            <span className={desk.seg} role="group" aria-labelledby={`${r.key}-lv`}>
              {[1, 2, 3, 4, 5].map((lv) => (
                <button key={lv} type="button" aria-pressed={r.level === lv} onClick={() => api.setLevel(r.key, lv)}>
                  {lv}
                </button>
              ))}
            </span>
            <small>{levelWord(r.level)}</small>
            {types.length > 1 ? (
              <button type="button" className={styles.type} data-alt={r.type !== types[0] || undefined} onClick={() => api.toggleType(r.key)}>
                Tüüp: {typeLabels[r.type]}
              </button>
            ) : null}
          </div>

          {LOCALES.map((l) => {
            const miss = !!r.id && l !== "et" && !langDone(r, l);
            return (
              <div key={l} className={styles.sheetLang} data-missing={miss || undefined}>
                {partsShown(r.type).map((f) => {
                  const head = partLabel(r.type, f);
                  const err = r.errors[`${f}.${l}`];
                  const empty = miss && needs(r).includes(f) && !clean(r.texts[f][l]);
                  return (
                    <label key={f} className={styles.sheetField}>
                      <span className={styles.sheetLabel}>
                        {LANG_NAME[l]}
                        {head ? ` · ${head}` : ""}
                        {empty ? <em>tõlge puudub</em> : null}
                      </span>
                      <textarea
                        className="sg-textarea"
                        data-preview={`${r.key}|${l}`}
                        rows={f === "body" && r.type !== "choice" ? 3 : 2}
                        value={r.texts[f][l] ?? ""}
                        aria-invalid={err ? true : undefined}
                        maxLength={1000}
                        onChange={(e) => api.edit(r.key, f, l, e.target.value)}
                        onBlur={() => void api.save(r.key)}
                      />
                      {err ? <span className={styles.err}>{err}</span> : null}
                    </label>
                  );
                })}
                {miss ? <p className={desk.hint}>{LANG_NAME[l]} keeles seda kaarti ei näidata, kuni tõlge on olemas.</p> : null}
              </div>
            );
          })}

          {note ? (
            <p className={styles.rowNote} data-tone={note.tone}>
              {note.text}
            </p>
          ) : null}

          <div className={styles.sheetFoot}>
            {r.id ? (
              <button
                type="button"
                className={`sg-btn ${desk.dangerBtn}`}
                onClick={() => {
                  const k = r.key;
                  onClose();
                  api.remove(k);
                }}
              >
                Kustuta
              </button>
            ) : null}
            <span className={styles.sheetSpace} />
            <button type="button" className={desk.iconBtn} aria-label="Eelmine kaart" disabled={!prev} onClick={() => go(prev)}>
              <Icon name="left" size={18} />
            </button>
            <button type="button" className={desk.iconBtn} aria-label="Järgmine kaart" disabled={!next} onClick={() => go(next)}>
              <Icon name="right" size={18} />
            </button>
            <button type="button" className="sg-btn sg-btn--primary" onClick={close}>
              Valmis
            </button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

function RowMenu({
  label,
  twoTypes,
  onDuplicate,
  onFirst,
  onLast,
  onType,
  onDelete,
}: {
  label: string;
  twoTypes: boolean;
  onDuplicate: () => void;
  onFirst: () => void;
  onLast: () => void;
  onType: () => void;
  onDelete: () => void;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const [open, setOpen] = useState(false);
  // a click elsewhere or Escape closes it
  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof globalThis.KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) ref.current?.removeAttribute("open");
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);
  const run = (fn: () => void) => () => {
    ref.current?.removeAttribute("open");
    fn();
  };
  return (
    <details className={styles.rowMenu} ref={ref} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary aria-label={`${label}: toimingud`} title="Toimingud">
        <Icon name="more" size={18} />
      </summary>
      <div role="menu">
        <button type="button" role="menuitem" onClick={run(onDuplicate)}>
          Dubleeri <kbd>Ctrl+D</kbd>
        </button>
        <button type="button" role="menuitem" onClick={run(onFirst)}>
          Tõsta algusesse
        </button>
        <button type="button" role="menuitem" onClick={run(onLast)}>
          Tõsta lõppu
        </button>
        {twoTypes ? (
          <button type="button" role="menuitem" onClick={run(onType)}>
            Muuda tüüpi <kbd>Alt+T</kbd>
          </button>
        ) : null}
        <button type="button" role="menuitem" data-danger onClick={run(onDelete)}>
          Kustuta <kbd>Ctrl+⌫</kbd>
        </button>
      </div>
    </details>
  );
}
