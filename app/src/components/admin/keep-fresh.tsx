"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** While something is happening on the server (letters going out), shows the page anew every few seconds, for a minute. */
export function KeepFresh({ every = 4000, times = 15 }: { every?: number; times?: number }) {
  const router = useRouter();
  useEffect(() => {
    let left = times;
    const t = setInterval(() => {
      router.refresh();
      if (--left <= 0) clearInterval(t);
    }, every);
    return () => clearInterval(t);
  }, [router, every, times]);
  return null;
}
