import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import styles from "./admin.module.css";

// Lists (docs/design/admin.md 5): one column template for the head and every row, rows that open in place
// (row-detail.tsx), filter chips with counts kept in the URL. On a phone the head goes and each row becomes the main fact
// in bold, the status tag on the right and a line of detail under them: a cell marked `data-main`, `data-tag` or
// `data-detail` shows there, any other cell only on a wide screen. Nothing scrolls sideways.

/**
 * The list's frame and its head. `cols` is the CSS grid template shared by the head and the rows; `colsMid` the one
 * for a middle-sized screen (768–1199 px), where the cells marked `data-wide` (in the head too) are left out.
 */
export function RowList({ cols, colsMid, head, id, children }: { cols: string; colsMid?: string; head: ReactNode; id?: string; children: ReactNode }) {
  return (
    <div className={styles.rowList} id={id} style={{ "--cols": cols, ...(colsMid ? { "--cols-mid": colsMid } : {}) } as CSSProperties}>
      <div className={styles.rowHead} aria-hidden="true">
        {head}
      </div>
      {children}
    </div>
  );
}

export type Chip = { value: string | null; label: string; count?: number };

/**
 * One choice per group, each with its count; the link keeps the rest of the URL. On a phone the toolbar's chips are one
 * row that scrolls sideways (phone-pass 3.2): the group marked `first` (the status) leads there.
 */
export function FilterChips({
  chips,
  current,
  href,
  label,
  first,
}: {
  chips: Chip[];
  current: string | null;
  href: (value: string | null) => string;
  label: string;
  first?: boolean;
}) {
  return (
    <nav className={styles.chips} aria-label={label} data-first={first || undefined}>
      {chips.map((c) => (
        <Link key={c.value ?? "all"} className={styles.chipLink} href={href(c.value)} aria-current={current === c.value ? "true" : undefined} scroll={false}>
          {c.label}
          {c.count !== undefined ? <b>{c.count}</b> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Two filter groups that share one sideways-scrolling row on a phone; side by side as before on a wider screen. */
export function ChipRow({ children }: { children: ReactNode }) {
  return <div className={styles.chipRow}>{children}</div>;
}

/** A URL with these search params, leaving out empty ones. */
export function withParams(path: string, params: Record<string, string | number | null | undefined>) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== null && v !== undefined && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `${path}?${s}` : path;
}
