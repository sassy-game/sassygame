import type { Metadata } from "next";
import Link from "next/link";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { getDb } from "@/db/client";
import { offersOf } from "@/domain/offers";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { offersAction } from "./actions";
import styles from "./offers.module.css";

// "same-origin": the token in this address never goes to another site
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: getDict(isLocale(locale) ? locale : "et").account.profile.offers, referrer: "same-origin", robots: { index: false } };
}

type Search = Record<string, string | string[] | undefined>;

/**
 * Where "no more offers" at the foot of a letter leads (canvas "E-mails", boards 14 and 15): one tap, no signing in, no
 * age question. Opening it changes nothing by itself, because mail programs open links to check them.
 */
export default async function OffersPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Search> }) {
  const locale = await pageLocale(params);
  const { t: token, done } = await searchParams;
  const o = getDict(locale).account.offers;
  const state = typeof token === "string" ? await offersOf(getDb(), token) : null;

  if (!state || typeof token !== "string") {
    return (
      <div className={`sg-narrow sg-glow ${styles.page}`}>
        <h1>{o.unknown}</h1>
        <p className="sg-lead">{o.unknownLead}</p>
        <Link href={routes.account(locale)} className="sg-btn sg-btn--primary">
          {o.account}
        </Link>
      </div>
    );
  }
  const back = state.on && done === "on";
  return (
    <div className={`sg-narrow sg-glow ${styles.page}`}>
      <h1>{state.on ? (back ? o.on : o.ask) : o.off}</h1>
      <p className="sg-lead">{state.on ? (back ? o.onLead : o.askLead) : o.offLead}</p>
      {done === "error" && (
        <p className="sg-note" role="alert">
          {o.error}
        </p>
      )}
      <form action={offersAction.bind(null, locale, token, !state.on)}>
        <button className={`sg-btn ${state.on && !back ? "sg-btn--primary" : "sg-btn--ghost"}`}>{state.on ? o.stop : o.back}</button>
      </form>
    </div>
  );
}
