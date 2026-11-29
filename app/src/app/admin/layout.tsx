import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "../globals.css";
import { fontVars } from "../fonts";
import { AdminNav } from "@/components/admin/admin-nav";
import styles from "@/components/admin/admin.module.css";
import { currentUser } from "@/server/session";

export const metadata: Metadata = { title: { default: "Haldus", template: "%s · Haldus · SASSYGAME" }, robots: { index: false, follow: false } };
export const viewport: Viewport = { themeColor: "#0f080d", width: "device-width", initialScale: 1 };

/**
 * The admin (Estonian only). Signed-in users whose address is in ADMIN_EMAILS. Every page, action and route handler
 * checks that again itself (app/admin/_lib/guard.ts): this layout is not rendered again on client-side navigation.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/et/login?next=/admin");
  return (
    <html lang="et" className={fontVars}>
      <body>
        {user.isAdmin ? (
          <div className={styles.shell}>
            <aside className={styles.side}>
              <Link href="/admin" className={styles.brand}>
                <strong>SASSYGAME</strong>
                <span>Haldus</span>
              </Link>
              <AdminNav />
              <div className={styles.sideFoot}>
                <span>{user.email}</span>
                <Link href="/et">Avalehele</Link>
              </div>
            </aside>
            <main className={styles.main}>{children}</main>
          </div>
        ) : (
          <main className="sg-narrow" style={{ paddingBlock: "4rem" }}>
            <h1>Ligipääs puudub</h1>
            <p className="sg-muted">See konto ei ole haldaja. Haldajate aadressid on Verceli muutujas ADMIN_EMAILS.</p>
            <Link className="sg-btn sg-btn--ghost" href="/">
              Avalehele
            </Link>
          </main>
        )}
      </body>
    </html>
  );
}
