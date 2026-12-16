"use client";

import { useState, type AnchorHTMLAttributes } from "react";
import { useSaveHub } from "./save-hub";

// "Proovi läbi" (docs/design/admin-f.md, 7): opens the pack's game in this tab, as a buyer sees it. The change typed a
// moment ago goes first: every waiting save is sent and the link waits for it (up to a few seconds).

const WAIT_MS = 5000;

export function TryLink({ href, children, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  const hub = useSaveHub();
  const [busy, setBusy] = useState(false);
  return (
    <a
      {...rest}
      href={href}
      aria-busy={busy || undefined}
      onClick={(e) => {
        rest.onClick?.(e);
        if (!hub || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
        e.preventDefault();
        setBusy(true);
        hub.flushAll();
        const start = Date.now();
        const go = () => {
          const waiting = hub.all().some((s) => s.kind === "dirty" || s.kind === "saving");
          if (!waiting || Date.now() - start > WAIT_MS) window.location.assign(href);
          else setTimeout(go, 150);
        };
        go();
      }}
    >
      {children}
    </a>
  );
}
