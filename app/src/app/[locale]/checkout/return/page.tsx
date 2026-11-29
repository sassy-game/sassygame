import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { packs } from "@/db/schema";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { routes } from "@/lib/routes";
import { paymentProvider } from "@/server/payments";
import { returnView } from "@/server/payments/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "../checkout.module.css";

// The provider's token is in this address: never sent on as a Referer, never indexed.
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.checkout.title, referrer: "no-referrer", robots: { index: false } };
}

type Search = Record<string, string | string[] | undefined>;

/**
 * Where the payer lands after paying (Montonio's returnUrl, with ?order-token=…) or after the test page or a 100 % discount
 * (?ref=<reference>). The token is verified and settled here too: the webhook may come before, after or never.
 */
export default async function CheckoutReturn({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const q = await searchParams;
  const query = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) {
    const value = Array.isArray(v) ? v[0] : v;
    if (typeof value === "string") query.set(k, value);
  }
  const user = await currentUser();
  const db = getDb();
  const view = await returnView(db, paymentProvider(), query, user?.id ?? null);
  const [pack] = view.order ? await db.select().from(packs).where(eq(packs.id, view.order.packId)).limit(1) : [];

  const t = getDict(locale);
  const r = t.store.result;
  const myGames = (
    <Link href={routes.my(locale)} className="sg-btn sg-btn--ghost">
      {t.common.nav.myGames}
    </Link>
  );

  let body: React.ReactNode;
  if (view.status === "paid") {
    body = (
      <>
        <h1>{r.paidTitle}</h1>
        <p className="sg-lead">
          {pack ? fill(r.paidLead, { pack: pick(pack.title, locale) }) : r.paidPlain}
        </p>
        <div className={styles.buttons}>
          {pack && (
            <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--primary">
              {r.play}
            </Link>
          )}
          {myGames}
        </div>
      </>
    );
  } else if (view.status === "pending") {
    body = (
      <>
        <h1>{r.pendingTitle}</h1>
        <p className="sg-lead">
          {r.pendingLead}
        </p>
        <div className={styles.buttons}>
          <Link href={`${routes.checkoutReturn(locale)}?${query.toString()}`} className="sg-btn sg-btn--primary" prefetch={false}>
            {r.refresh}
          </Link>
          {myGames}
        </div>
      </>
    );
  } else if (view.status === "failed") {
    body = (
      <>
        <h1>{r.failedTitle}</h1>
        <p className="sg-lead">
          {r.failedLead}
        </p>
        <div className={styles.buttons}>
          <Link href={pack ? routes.checkout(locale, pack.slug) : routes.store(locale)} className="sg-btn sg-btn--primary">
            {t.common.actions.retry}
          </Link>
          <Link href={routes.store(locale)} className="sg-btn sg-btn--ghost">
            {t.common.nav.store}
          </Link>
        </div>
      </>
    );
  } else {
    body = (
      <>
        <h1>{r.unknownTitle}</h1>
        <p className="sg-lead">
          {r.unknownLead}
        </p>
        <div className={styles.buttons}>
          {myGames}
          <Link href={routes.store(locale)} className="sg-btn sg-btn--ghost">
            {t.common.nav.store}
          </Link>
        </div>
      </>
    );
  }

  return (
    <div className={`sg-narrow ${styles.result}`} data-world={pack ? WORLD_OF_KIND[pack.kind] : undefined}>
      {body}
    </div>
  );
}
