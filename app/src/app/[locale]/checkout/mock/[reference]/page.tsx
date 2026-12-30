import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { packs } from "@/db/schema";
import { bundlePacksOf, orderByReference } from "@/domain/orders";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { pick } from "@/i18n/field";
import { formatPrice } from "@/lib/money";
import { routes } from "@/lib/routes";
import { paymentProvider } from "@/server/payments";
import { readMethod } from "@/server/payments/provider";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import styles from "../../checkout.module.css";
import { settleMock } from "./actions";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").store.mock.title, robots: { index: false } };
}

/** The test payment page: exists only with PAYMENT_PROVIDER=mock (else 404). No money, clearly labelled. It names the way of paying that was chosen. */
export default async function MockPaymentPage({ params, searchParams }: { params: Promise<{ locale: string; reference: string }>; searchParams: Promise<{ method?: string | string[] }> }) {
  const { reference: encoded } = await params;
  const locale = await pageLocale(params);
  const reference = decodeURIComponent(encoded);
  const method = readMethod((await searchParams).method);
  if (paymentProvider()?.name !== "mock") notFound();
  const user = await currentUser();
  if (!user) redirect(routes.login(locale, routes.checkoutMock(locale, reference, method)));
  const db = getDb();
  const order = await orderByReference(db, reference);
  if (!order || order.userId !== user.id || order.provider !== "mock") notFound();
  if (order.status !== "pending") redirect(`${routes.checkoutReturn(locale)}?ref=${encodeURIComponent(order.reference)}`);
  const titles = order.packId
    ? (await db.select({ title: packs.title }).from(packs).where(eq(packs.id, order.packId)).limit(1)).map((p) => p.title)
    : order.kind === "gift_card"
      ? [{ [locale]: getDict(locale).store.gift.card }]
      : ((await bundlePacksOf(db, [order.id])).get(order.id) ?? []).map((p) => p.title);

  const { mock: t, checkout: c } = getDict(locale).store;
  const action = settleMock.bind(null, locale, order.reference);
  return (
    <div className={`sg-narrow ${styles.page}`}>
      <div className={`sg-panel ${styles.test}`}>
        <span className={styles.badge}>{t.badge}</span>
        <h1>{t.title}</h1>
        <p className="sg-note" role="note">
          {t.note}
        </p>
        <dl className={styles.summary}>
          <div className={styles.row}>
            <dt>{t.reference}</dt>
            <dd>{order.reference}</dd>
          </div>
          <div className={styles.row}>
            <dt>{t.pack}</dt>
            <dd>{titles.length ? titles.map((title) => pick(title, locale)).join(", ") : "—"}</dd>
          </div>
          <div className={styles.row}>
            <dt>{c.method}</dt>
            <dd>{method === "card" ? c.methodCard : c.methodBank}</dd>
          </div>
          <div className={`${styles.row} ${styles.total}`}>
            <dt>{t.amount}</dt>
            <dd>{formatPrice(order.amountCents, locale)}</dd>
          </div>
        </dl>
        <form action={action} className={styles.buttons}>
          <button className="sg-btn sg-btn--primary sg-btn--block" name="outcome" value="pay">
            {t.pay}
          </button>
          <button className="sg-btn sg-btn--ghost sg-btn--block" name="outcome" value="cancel">
            {t.cancel}
          </button>
        </form>
      </div>
    </div>
  );
}
