// Changes an autosave form could not send (no connection, a failing server, a lost session) are kept on this device
// (localStorage), so closing the tab, a reload or leaving the page does not lose them (docs/design/admin.md 2.5, 2.7).
// The form offers them back when it opens again; the person chooses to restore them, since the record may have changed
// elsewhere since. A save that goes through drops them.

const PREFIX = "sg-admin-unsaved:";
const MAX_AGE_MS = 14 * 86_400_000;

export type Unsaved = { at: number; sig: string; entries: [string, string][] };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

/** The form's field names, sorted, once each: a stored draft is offered only to a form with the same fields. */
export const signature = (names: string[]) => [...new Set(names.filter(Boolean))].sort().join(",");

const storage = (): Store | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null; // storage switched off
  }
};

export function keepUnsaved(key: string, value: Unsaved, store: Store | null = storage()) {
  try {
    store?.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // full or switched off: the changes still wait in the page
  }
}

export function readUnsaved(key: string, sig: string, now = Date.now(), store: Store | null = storage()): Unsaved | null {
  const raw = store?.getItem(PREFIX + key);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Unsaved;
    const fresh = typeof v.at === "number" && now - v.at < MAX_AGE_MS;
    const shaped = Array.isArray(v.entries) && v.entries.every((e) => Array.isArray(e) && e.length === 2 && e.every((x) => typeof x === "string"));
    if (fresh && shaped && v.sig === sig) return v;
    if (!fresh || !shaped) store?.removeItem(PREFIX + key);
    return null;
  } catch {
    store?.removeItem(PREFIX + key);
    return null;
  }
}

export function dropUnsaved(key: string, store: Store | null = storage()) {
  try {
    store?.removeItem(PREFIX + key);
  } catch {
    // nothing to do
  }
}

/** Two drafts of one form as one: `newer`'s value for every name in `names`, `older`'s for the rest. */
export function mergeEntries(older: [string, string][], newer: [string, string][], names: ReadonlySet<string>): [string, string][] {
  const has = new Set(older.map(([k]) => k));
  return [...older.filter(([k]) => !names.has(k)), ...newer.filter(([k]) => names.has(k) || !has.has(k))];
}

/** The same values under the same names (their order among other names does not matter)? */
export function sameEntries(a: [string, string][], b: [string, string][]): boolean {
  const flat = (x: [string, string][]) => JSON.stringify([...Map.groupBy(x, ([k]) => k)].map(([k, v]) => [k, v.map((e) => e[1])]).sort(([p], [q]) => (p < q ? -1 : p > q ? 1 : 0)));
  return flat(a) === flat(b);
}

// ------------------------------------------------------------ the form side (browser only)

/**
 * Sent to a form just before kept values go back into its fields (use-restore.ts). A part that draws as many fields as
 * it has rows (the parts of a letter) draws the kept ones first, or their texts would have nowhere to go.
 */
export const RESTORE_EVENT = "sg:restore";
export type RestoreDetail = { entries: [string, string][]; skip: ReadonlySet<string> };

/** The form's text values (a file upload is never kept). */
export function formEntries(form: HTMLFormElement, skip: string[]): [string, string][] {
  return [...new FormData(form).entries()].flatMap(([k, v]) => (typeof v === "string" && !skip.includes(k) ? [[k, v] as [string, string]] : []));
}

export const formSignature = (form: HTMLFormElement, skip: string[]) =>
  signature([...form.elements].flatMap((el) => ("name" in el && typeof el.name === "string" && el.name && !skip.includes(el.name) ? [el.name] : [])));

/** Puts kept values back into the form's fields (the n-th value of a name into its n-th field; ticks by value), but for the names in `skip`. */
export function fillForm(form: HTMLFormElement, entries: [string, string][], skip: ReadonlySet<string> = new Set()) {
  form.dispatchEvent(new CustomEvent<RestoreDetail>(RESTORE_EVENT, { detail: { entries, skip } }));
  const byName = new Map<string, string[]>();
  for (const [k, v] of entries) byName.set(k, [...(byName.get(k) ?? []), v]);
  const seen = new Map<string, number>();
  for (const el of [...form.elements]) {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement) || !el.name || el.disabled || skip.has(el.name)) continue;
    if (el instanceof HTMLInputElement && el.type === "file") continue;
    const values = byName.get(el.name) ?? [];
    if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
      el.checked = values.includes(el.value);
      continue;
    }
    if (el instanceof HTMLSelectElement && el.multiple) {
      for (const o of el.options) o.selected = values.includes(o.value);
      continue;
    }
    const i = seen.get(el.name) ?? 0;
    seen.set(el.name, i + 1);
    if (i < values.length) el.value = values[i];
  }
}
