// The shape of one dictionary area: Estonian is the reference; English and Russian must have the same keys.
// Usage: export const game = area({ ... }, { ... }, { ... });

type Shape<T> = { [K in keyof T]: T[K] extends string ? string : Shape<T[K]> };

export function area<T extends Record<string, unknown>>(et: T, en: Shape<T>, ru: Shape<T>) {
  return { et, en: en as unknown as T, ru: ru as unknown as T };
}
