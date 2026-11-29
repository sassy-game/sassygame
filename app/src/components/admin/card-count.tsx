"use client";

import { useSyncExternalStore } from "react";

// The pack editor's "N kaarti" in the head: the card table saves without a page render, so it tells this count how many
// cards it holds now. Until the table is there (and after it goes), the count the page was rendered with is shown.

const counts = new Map<string, number>();
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const tell = () => listeners.forEach((fn) => fn());

/** The card table's count of saved cards (null when the table goes away). */
export function publishCardCount(packId: string, n: number | null) {
  if (n === null ? !counts.has(packId) : counts.get(packId) === n) return;
  if (n === null) counts.delete(packId);
  else counts.set(packId, n);
  tell();
}

export const cardsLabel = (n: number) => `${n} ${n === 1 ? "kaart" : "kaarti"}`;

export function CardCount({ packId, initial }: { packId: string; initial: number }) {
  const n = useSyncExternalStore(
    subscribe,
    () => counts.get(packId) ?? initial,
    () => initial,
  );
  return <>{cardsLabel(n)}</>;
}
