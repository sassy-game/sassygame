import type { Metadata } from "next";
import Link from "next/link";
import { pageMetadata } from "@/components/content/metadata";
import { SubBar } from "@/components/site/sub-bar";
import { getDb } from "@/db/client";
import { GIFT_MESSAGE_MAX, GIFT_SENDER_MAX, giftSendDays, loadGiftSettings } from "@/domain/gift-cards";
import { isLocale } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import { routes } from "@/lib/routes";
import { paymentMethods } from "@/server/payments";
import { currentUser } from "@/server/session";
import { pageLocale } from "@/app/[locale]/store/_shared/locale";
import { giftPayAction } from "./actions";
import styles from "./gift-card.module.css";
import { GiftForm } from "./gift-form";

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale: raw } = await params;
  const locale = isLocale(raw) ? raw : "et";
  const t = getDict(locale).store.gift;
  return pageMetadata({ locale, path: routes.giftCard, title: t.card, description: t.description });
}

/** Buying a gift card. Anyone sees the form; signing in comes only before paying. */
export default async function GiftCardPage({ params }: { params: Promise<{ locale: string }> }) {
  const locale = await pageLocale(params);
  const [settings, user, methods] = await Promise.all([loadGiftSettings(getDb()), currentUser(), paymentMethods()]);
  const t = getDict(locale);
  const g = t.store.gift;
  return (
    <>
      <SubBar back={routes.store(locale)} backLabel={t.common.actions.back} label={g.card} menu={locale} />
      <div className={`sg-narrow sg-glow ${styles.page}`}>
        {settings.enabled ? (
          <>
            {!methods.length && <p className="sg-note">{t.store.checkout.errors.notAvailable}</p>}
            <GiftForm
              action={giftPayAction.bind(null, locale)}
              locale={locale}
              amounts={settings.amounts}
              methods={methods}
              days={giftSendDays()}
              limits={{ sender: GIFT_SENDER_MAX, message: GIFT_MESSAGE_MAX }}
              signedIn={!!user}
              t={g}
              c={t.store.checkout}
            />
          </>
        ) : (
          <div className={styles.off}>
            <h1>{g.card}</h1>
            <p className="sg-lead">{g.off}</p>
            <Link href={routes.store(locale)} className="sg-btn sg-btn--primary">
              {t.common.nav.store}
            </Link>
          </div>
        )}
      </div>
    </>
  );
}
