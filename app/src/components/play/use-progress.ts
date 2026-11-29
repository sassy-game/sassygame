"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import { parseSavedGame, savedGameKey, type SavedGame } from "@/domain/play/saved";
import { readLocal, useLocal, writeLocal } from "./local-store";

/** A server action that saves the position of a signed-in player (bound to the pack on the server). */
export type SaveAction = (position: number) => Promise<void>;

const DEBOUNCE_MS = 700;

/**
 * Where the player is in a pack. Every change goes to localStorage at once (with scores and seed); for a signed-in
 * player the position also goes to the server, debounced so quick taps send one request, and flushed on leaving.
 */
export function useProgress(slug: string, saveAction: SaveAction | null) {
  const key = savedGameKey(slug);
  const raw = useLocal(key);
  const local = useMemo(() => parseSavedGame(raw), [raw]);
  const pending = useRef<number | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const position = pending.current;
    pending.current = null;
    if (position !== null && saveAction) saveAction(position).catch(() => {});
  }, [saveAction]);

  /** `fresh`: forget the saved scores and seed (a new game). */
  const save = useCallback(
    (position: number, extra: Omit<SavedGame, "p"> = {}, fresh = false) => {
      const base = fresh ? {} : parseSavedGame(readLocal(key));
      writeLocal(key, JSON.stringify({ ...base, ...extra, p: position }));
      if (!saveAction) return;
      pending.current = position;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, DEBOUNCE_MS);
    },
    [key, saveAction, flush],
  );

  useEffect(() => {
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, [flush]);

  return { local, save };
}
