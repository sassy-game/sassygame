import type { Metadata } from "next";
import { purchaseTitle } from "@/app/[locale]/account/purchase-title";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { formatDate, formatOnDay, formatUntil } from "@/components/content/format";
import { pageMetadata } from "@/components/content/metadata";
import { SubBar } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { loadBundleSettings } from "@/domain/bundle";
import { DEFAULT_REFERENCE_PREFIX } from "@/domain/orders";
import { purchasesOf, WITHDRAW_CONTRACT_MAX, WITHDRAW_NAME_MAX, type Right } from "@/domain/withdrawals";
import { isLocale, type Locale } from "@/i18n/config";
import { fill, getDict, type Dict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { referencePrefix } from "@/server/payments";
import { currentUser } from "@/server/session";
import { withdrawAction } from "./actions";
import { WithdrawForm } from "./withdraw-form";
import styles from "./withdraw.module.css";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).withdraw;
  return pageMetadata({ locale, path: routes.withdraw, title: t.title, description: t.description });
}

/** The newest purchases in the list; an older one is "another purchase". */
const SHOWN = 10;

function rightLine(right: Right, bundle: boolean, locale: Locale, t: Dict["withdraw"]): string {
  if (right.kind === "yes") return fill(t.until, { until: formatUntil(right.until, locale) });
  if (right.kind === "late") return fill(t.late, { day: formatOnDay(right.until, locale, true) });
  return bundle ? t.openedAll : t.opened;
}

/**
 * "Taganen lepingust" (VÕS § 56⁴): open to anyone, signed in or not, and never behind the age question. `?ref=`: the order's
 * number from a purchase letter or Konto.
 */
export default async function WithdrawPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const locale = await pageLocale(params);
  const { ref } = await searchParams;
  const wanted = typeof ref === "string" ? ref.trim().slice(0, WITHDRAW_CONTRACT_MAX) : "";
  const t = getDict(locale);
  const w = t.withdraw;
  const user = await currentUser();
  const db = getDb();
  const [bought, bundle] = user ? await Promise.all([purchasesOf(db, user.id), loadBundleSettings(db)]) : [[], null];
  const list = bought.filter((o, i) => i < SHOWN || o.reference === wanted);

  // the purchase the link names, else the newest that still can be withdrawn from
  const own = list.find((o) => o.reference === wanted) ?? (wanted ? undefined : list.find((o) => o.right.kind === "yes"));
  const start = { pick: own?.reference ?? (wanted ? "other" : ""), name: user?.name ?? "", contract: own ? "" : wanted, email: user?.email ?? "" };

  return (
    <>
      <SubBar back={routes.store(locale)} backLabel={t.common.actions.back} label={w.bar} menu={locale} />
      <div className={`sg-narrow ${styles.page}`}>
        <WithdrawForm
          action={withdrawAction.bind(null, locale)}
          purchases={list.map((o) => ({
            reference: o.reference,
            title: purchaseTitle(o, bundle?.title, locale, t.account.profile),
            bought: fill(w.bought, { date: o.paidAt ? formatDate(o.paidAt, locale) : "", reference: o.reference }),
            right: rightLine(o.right, o.bundle, locale, w),
            open: o.right.kind === "yes",
          }))}
          start={start}
          example={`${referencePrefix() ?? DEFAULT_REFERENCE_PREFIX}12345678`}
          limits={{ name: WITHDRAW_NAME_MAX, contract: WITHDRAW_CONTRACT_MAX }}
          store={routes.store(locale)}
          t={w}
        />
      </div>
    </>
  );
}
