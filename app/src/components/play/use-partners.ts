"use client";

import { useCallback, useMemo } from "react";
import { cleanName, parseNames, partnerName, type Names } from "@/domain/play/names";
import type { Partner } from "@/domain/play/turns";
import { readLocal, useLocal, writeLocal } from "./local-store";

const KEY = "sg.partners";

/** The optional partner names, kept on this phone for every pack. `name(p)` falls back to "Partner 1/2". */
export function usePartners(fallbacks: Names) {
  const raw = useLocal(KEY);
  const names = useMemo(() => parseNames(raw), [raw]);
  const [f0, f1] = fallbacks;

  const setName = useCallback((p: Partner, value: string) => {
    const next = parseNames(readLocal(KEY));
    next[p] = cleanName(value);
    writeLocal(KEY, next[0] || next[1] ? JSON.stringify(next) : null);
  }, []);

  const name = useCallback((p: Partner) => partnerName(names, p, [f0, f1]), [names, f0, f1]);

  return { names, setName, name };
}
