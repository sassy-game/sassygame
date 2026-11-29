"use client";

import { useEffect } from "react";

/** Registers /sw.js (production only: in dev a worker would cache stale bundles). */
export function ServiceWorker() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
