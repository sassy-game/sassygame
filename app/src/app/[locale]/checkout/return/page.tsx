import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import Link from "next/link";
import { packPhoto } from "@/components/photo/photos";
import { getDb } from "@/db/client";
import { packs } from "@/db/schema";
import { loadBundleSettings } from "@/domain/bundle";
import { WORLD_OF_KIND } from "@/domain/game-kinds";
import { giftCardOfOrder } from "@/domain/gift-cards";
import { bundlePacksOf, isBundleOrder } from "@/domain/orders";
import { packsOfPresent, presentOfOrder, presentState } from "@/domain/presents";
import { isLocale } from "@/i18n/config";
import { fill, getDict } from "@/i18n/dict";
import { formatDate } from "@/components/content/format";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { serverEnv } from "@/server/env";
import { letterAfterPaid } from "@/server/mails/after-paid";
import { paymentProvider } from "@/server/payments";
import { returnView } from "@/server/payments/routes";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { ForgetGiftDraft } from "@/app/[locale]/gift-card/forget-draft";
import { CopyLink } from "@/app/[locale]/gift/_shared/copy-link";
import { PresentPack } from "@/app/[locale]/gift/_shared/present-pack";
import giving from "@/app/[locale]/gift/_shared/present.module.css";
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
  const isPresent = view.order?.kind === "present";
  const present = isPresent && view.order ? await presentOfOrder(db, view.order.id) : null;

  const t = getDict(locale);
  const r = t.store.result;
  const myGames = (
    <Link href={routes.my(locale)} className="sg-btn sg-btn--ghost">
      {t.common.nav.myGames}
    </Link>
  );

  // after a payment that did not go through: back to where this purchase starts
  const again = isPresent
    ? pack
      ? routes.givePack(locale, pack.slug)
      : routes.giveBundle(locale, Object.fromEntries((bundle ?? []).map((p) => [WORLD_OF_KIND[p.kind], p.slug])))
    : pack
      ? routes.checkout(locale, pack.slug)
      : bundle
        ? routes.bundle(locale)
        : gift
          ? routes.giftCard(locale)
          : routes.store(locale);

  let body: React.ReactNode;
  let frame = styles.result;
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
  } else if (view.status === "paid" && present && view.order) {
    // the buyer comes back here from their purchases too, to copy the link again or to see whether it has been opened
    const given = await packsOfPresent(db, present);
    const names = given.packs.map((p) => pick(p.title, locale));
    const state = presentState(present);
    const later = present.sendAt && present.sendAt > new Date() ? formatDate(present.sendAt, locale) : null;
    const [title, lead] =
      state === "opened"
        ? [r.presentOpened, r.presentOpenedLead]
        : state === "expired"
          ? [r.presentExpired, r.presentExpiredLead]
          : !present.recipientEmail
            ? [r.presentLink, r.presentLinkLead]
            : [later ? r.presentLater : r.presentMail, fill(later ? r.presentLaterLead : r.presentMailLead, { email: present.recipientEmail, date: later ?? "" })];
    frame = `sg-glow ${giving.page}`;
    body = (
      <>
        <ForgetGiftDraft />
        <h1>{title}</h1>
        <p className={`sg-lead ${giving.sent}`}>{lead}</p>
        <PresentPack
          photos={given.packs.map(packPhoto)}
          title={bundle ? bundleTitle : names[0]}
          sub={present.openedAt ? fill(r.presentOpenedOn, { date: formatDate(present.openedAt, locale) }) : bundle ? names.join(", ") : state === "ready" ? r.presentWaits : ""}
          price={formatPrice(view.order.amountCents, locale)}
        />
        {state === "ready" ? (
          <div className={giving.link}>
            <span className={giving.linkLabel}>{present.recipientEmail ? r.linkOr : r.link}</span>
            <CopyLink value={serverEnv().SITE_URL + routes.present(locale, present.token)} label={r.link} copy={t.store.present.copy} copied={t.store.present.copied} />
            <p className={giving.hint}>{r.linkHint}</p>
          </div>
        ) : null}
        <Link href={routes.store(locale)} className="sg-btn sg-btn--ghost sg-btn--block">
          {r.toStore}
        </Link>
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
          {gift ? r.giftPending : isPresent ? r.presentPending : r.pendingLead}
        </p>
        <div className={styles.buttons}>
          <Link href={`${routes.checkoutReturn(locale)}?${query.toString()}`} className="sg-btn sg-btn--primary" prefetch={false}>
            {r.refresh}
          </Link>
          {gift || isPresent ? null : myGames}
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
          <Link href={again} className="sg-btn sg-btn--primary">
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
    <div className={`sg-narrow ${frame}`} data-world={pack ? WORLD_OF_KIND[pack.kind] : undefined}>
      {body}
    </div>
  );
}
