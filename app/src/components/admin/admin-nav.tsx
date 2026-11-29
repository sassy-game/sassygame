"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "./admin.module.css";

const LINKS = [
  { href: "/admin", label: "Ülevaade" },
  { href: "/admin/packs", label: "Pakid" },
  { href: "/admin/posts", label: "Ajakiri" },
  { href: "/admin/pages", label: "Lehed" },
  { href: "/admin/codes", label: "Sooduskoodid" },
  { href: "/admin/creators", label: "Loojad" },
  { href: "/admin/orders", label: "Tellimused" },
  { href: "/admin/users", label: "Kasutajad" },
] as const;

export function AdminNav() {
  const path = usePathname();
  const current = (href: string) => (href === "/admin" ? path === "/admin" : path === href || path.startsWith(`${href}/`));
  return (
    <nav className={styles.nav} aria-label="Haldus">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={current(l.href) ? "page" : undefined}>
          {l.label}
        </Link>
      ))}
    </nav>
  );
}
