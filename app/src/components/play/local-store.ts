"use client";

import { useSyncExternalStore } from "react";

// localStorage for the players: partner names, where an anonymous player stopped, scores and the surprise seed.
// Private windows and blocked storage throw; everything here then quietly works without saving.

const listeners = new Set<() => void>();

export function readLocal(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLocal(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Storage is full or blocked: play goes on without saving.
  }
  for (const l of listeners) l();
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  window.addEventListener("storage", onChange);
  return () => {
    listeners.delete(onChange);
    window.removeEventListener("storage", onChange);
  };
}

/** A localStorage value that re-renders on change. Null on the server and in the first (hydrating) render. */
export function useLocal(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readLocal(key),
    () => null,
  );
}
