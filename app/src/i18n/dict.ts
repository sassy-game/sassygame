// UI texts. Each area has its own file in ./dict/ with { et, en, ru }; Estonian is the reference shape and the
// other two must have exactly the same keys (checked by tests/i18n.test.ts and by the `Area` type).
// Admin screens are Estonian only and keep their texts next to the components.

import { DEFAULT_LOCALE, isLocale, type Locale } from "./config";
import { common } from "./dict/common";
import { game } from "./dict/game";
import { store } from "./dict/store";
import { account } from "./dict/account";
import { journal } from "./dict/journal";
import { landing } from "./dict/landing";
import { withdraw } from "./dict/withdraw";

export const AREAS = { common, game, store, account, journal, landing, withdraw };

type Areas = typeof AREAS;
export type Dict = { [K in keyof Areas]: Areas[K]["et"] };

const cache = new Map<Locale, Dict>();

export function getDict(requested: Locale): Dict {
  // A value that is not a locale (a cast somewhere upstream) gets the default dictionary and never a cache entry of its own.
  const locale = isLocale(requested) ? requested : DEFAULT_LOCALE;
  let dict = cache.get(locale);
  if (!dict) {
    dict = Object.fromEntries(Object.entries(AREAS).map(([k, area]) => [k, area[locale]])) as Dict;
    cache.set(locale, dict);
  }
  return dict;
}

/** Fills {name} placeholders. */
export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in values ? String(values[k]) : `{${k}}`));
}
