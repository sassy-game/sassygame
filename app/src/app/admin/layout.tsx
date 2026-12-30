import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import "../globals.css";
import { fontVars } from "../fonts";
import { getDb } from "@/db/client";
import { navCounts } from "@/domain/admin/dashboard";
import { AdminShell, type Theme } from "@/components/admin/shell";
import styles from "@/components/admin/admin.module.css";
import { ReviewComments } from "@/components/site/review-comments";
import { reviewCommentsOn } from "@/server/design-feedback";
import { serverEnv } from "@/server/env";
import { currentUser } from "@/server/session";
import { searchAction } from "./_actions/search";

export const metadata: Metadata = { title: { default: "Haldus", template: "%s · Haldus · SASSYGAME" }, robots: { index: false, follow: false } };
export const viewport: Viewport = {
  // night is the default, whatever the device's own setting
  themeColor: "#000000",
  width: "device-width",
  initialScale: 1,
  // as on the site: opened from the installed app, the top bar then knows how far down the phone's clock reaches
  viewportFit: "cover",
};

/**
 * The admin (Estonian only). Signed-in users whose address is in ADMIN_EMAILS. Every page, action and route handler
 * checks that again itself (app/admin/_lib/guard.ts): this layout is not rendered again on client-side navigation.
 * The look is direction F (night by default, day on request, or the device's own setting with "Auto"): see
 * docs/design/admin.md and admin-f.md.
 */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/et/login?next=/admin");
  const saved = (await cookies()).get("sg-admin-theme")?.value;
  const theme: Theme = saved === "light" || saved === "auto" ? saved : "night";
  return (
    <html lang="et" className={fontVars}>
      <body className={styles.desk} data-theme={theme === "auto" ? undefined : theme}>
        {user.isAdmin ? (
          <AdminShell email={user.email} counts={await navCounts(getDb())} theme={theme} search={searchAction}>
            {children}
          </AdminShell>
        ) : (
          <main className={styles.denied}>
            <h1>Ligipääs puudub</h1>
            <p>See konto ei ole haldaja. Haldajate aadressid on Verceli muutujas ADMIN_EMAILS.</p>
            <Link className="sg-btn sg-btn--ghost" href="/">
              Avalehele
            </Link>
          </main>
        )}
        {reviewCommentsOn(serverEnv()) && <ReviewComments area="admin" />}
      </body>
    </html>
  );
}
