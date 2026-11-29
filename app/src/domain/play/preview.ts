import type { Access } from "@/domain/packs";

// What of a pack is sent to the player. The server slices here, so locked cards' texts never reach the browser.

/** The playable part of a pack's cards (or scenarios) and how many stay locked behind the purchase. */
export function previewSlice<T>(items: readonly T[], access: Access): { playable: T[]; lockedCount: number } {
  if (access.full) return { playable: [...items], lockedCount: 0 };
  const playable = items.slice(0, Math.max(0, Math.floor(access.preview)));
  return { playable, lockedCount: items.length - playable.length };
}

/** May the item at this index be played? */
export const isPlayable = (index: number, access: Access) => index >= 0 && (access.full || index < access.preview);

/**
 * Where to continue from a saved position: the saved index when it is inside the deck and not at its start,
 * else null (nothing to continue: start from the beginning).
 */
export function resumeIndex(saved: number | null | undefined, length: number): number | null {
  if (typeof saved !== "number" || !Number.isInteger(saved)) return null;
  return saved > 0 && saved < length ? saved : null;
}
