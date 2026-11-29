import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import "../globals.css";
import { fontVars } from "../fonts";
import { currentUser } from "@/server/session";

export const metadata: Metadata = { title: { default: "Haldus", template: "%s · Haldus · SASSYGAME" }, robots: { index: false, follow: false } };

/** The admin (Estonian only). Signed-in users whose address is in ADMIN_EMAILS. */
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();
  if (!user) redirect("/et/login?next=/admin");
  return (
    <html lang="et" className={fontVars}>
      <body>
        {user.isAdmin ? (
          children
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
