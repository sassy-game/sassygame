import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { packs } from "@/db/schema";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { giftCardOfOrder } from "@/domain/gift-cards";
import { bundlePacksOf, isBundleOrder } from "@/domain/orders";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { formatDate } from "@/components/content/format";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider } from "@/server/payments";
import { returnView } from "@/server/payments/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { ForgetGiftDraft } from "@/app/[locale]/gift-card/forget-draft";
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
  const view = await returnView(db, paymentProvider(), query, user?.id ?? null, new Date(), letterAfterPaid);
  const [pack] = view.order?.packId ? await db.select().from(packs).where(eq(packs.id, view.order.packId)).limit(1) : [];
  // a bundle order: its three packs, under the bundle's own name
  const bundle = view.order && isBundleOrder(view.order) ? (await bundlePacksOf(db, [view.order.id])).get(view.order.id) ?? [] : null;
  const bundleTitle = bundle ? pick((await loadBundleSettings(db)).title, locale) : "";

  const gift = view.order?.kind === "gift_card";
  const card = gift && view.order ? await giftCardOfOrder(db, view.order.id) : null;

  const t = getDict(locale);
  const r = t.store.result;
  const myGames = (
    <Link href={routes.my(locale)} className="sg-btn sg-btn--ghost">
      {t.common.nav.myGames}
    </Link>
  );

  let body: React.ReactNode;
  if (view.status === "paid" && card) {
    const later = card.sendAt && card.sendAt > new Date();
    body = (
      <>
        <ForgetGiftDraft />
        <h1>{r.paidTitle}</h1>
        <p className="sg-lead">{fill(later ? r.giftPaidLater : r.giftPaid, { email: card.recipientEmail, date: later ? formatDate(card.sendAt!, locale) : "" })}</p>
        <div className={styles.buttons}>
          <Link href={routes.store(locale)} className="sg-btn sg-btn--primary">
            {t.common.nav.store}
          </Link>
          <Link href={routes.giftCard(locale)} className="sg-btn sg-btn--ghost">
            {r.giftMore}
          </Link>
        </div>
      </>
    );
  } else if (view.status === "paid") {
    body = (
      <>
        <h1>{r.paidTitle}</h1>
        <p className="sg-lead">
          {pack
            ? fill(r.paidLead, { pack: pick(pack.title, locale) })
            : bundle?.length
              ? fill(r.bundleLead, { title: bundleTitle, packs: bundle.map((p) => pick(p.title, locale)).join(", ") })
              : r.paidPlain}
        </p>
        <div className={styles.buttons}>
          {pack && (
            <Link href={routes.play(locale, pack.slug)} className="sg-btn sg-btn--primary">
              {r.play}
            </Link>
          )}
          {bundle ? (
            <Link href={routes.my(locale)} className="sg-btn sg-btn--primary">
              {t.common.nav.myGames}
            </Link>
          ) : (
            myGames
          )}
        </div>
      </>
    );
  } else if (view.status === "short") {
    body = (
      <>
        <h1>{r.shortTitle}</h1>
        {view.order ? <p className="sg-lead">{fill(r.shortLead, { sum: formatPrice(view.order.amountCents, locale), ref: view.order.reference })}</p> : null}
        <div className={styles.buttons}>
          <Link href={routes.store(locale)} className="sg-btn sg-btn--primary">
            {t.common.nav.store}
          </Link>
        </div>
      </>
    );
  } else if (view.status === "pending") {
    body = (
      <>
        <h1>{r.pendingTitle}</h1>
        <p className="sg-lead">
          {gift ? r.giftPending : r.pendingLead}
        </p>
        <div className={styles.buttons}>
          <Link href={`${routes.checkoutReturn(locale)}?${query.toString()}`} className="sg-btn sg-btn--primary" prefetch={false}>
            {r.refresh}
          </Link>
          {gift ? null : myGames}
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
          <Link href={pack ? routes.checkout(locale, pack.slug) : bundle ? routes.bundle(locale) : gift ? routes.giftCard(locale) : routes.store(locale)} className="sg-btn sg-btn--primary">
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
