import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import type { Locale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { safeNext } from "@/lib/safe-next";
import { linkAddress } from "@/server/auth";
import { currentUser } from "@/server/session";

// "same-origin", not "no-referrer": the token in this address never goes to another site, and the sign-in form's POST keeps its
// Origin header. Under "no-referrer" browsers send `Origin: null` on a POST, sameOrigin() refuses it and the link never signs in.
export const metadata: Metadata = { referrer: "same-origin", robots: { index: false } };

/** Where the sign-in e-mail's link lands: shows which account it opens and signs in only on a click (POST /api/auth/link). */
export default async function ConfirmLogin({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ t?: string; n?: string }>;
}) {
  const locale = (await params).locale as Locale;
  const q = await searchParams;
  const t = getDict(locale).account.login;
  const email = q.t ? await linkAddress(getDb(), q.t).catch(() => null) : null;
  if (!q.t || !email) redirect(`${routes.login(locale)}?e=link`);
  const user = await currentUser();
  const next = safeNext(q.n, routes.account(locale));
  if (user?.email === email) redirect(next);

  return (
    <div className="sg-narrow" style={{ paddingBlock: "3rem" }}>
      <h1>{t.confirmTitle}</h1>
      <p className="sg-lead">{fill(t.confirmLead, { email })}</p>
      {user && <p className="sg-note">{fill(t.switchNote, { current: user.email })}</p>}
      <form method="post" action="/api/auth/link" style={{ marginTop: "1.5rem" }}>
        <input type="hidden" name="t" value={q.t} />
        <input type="hidden" name="l" value={locale} />
        <input type="hidden" name="n" value={next} />
        <button className="sg-btn sg-btn--primary sg-btn--block">{t.confirmButton}</button>
      </form>
    </div>
  );
}
