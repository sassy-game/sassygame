import type { Q } from "@/db/client";
import { GIFT_MESSAGE_MAX, GIFT_SENDER_MAX, giftSendDays } from "@/domain/gift-cards";
import { loadMailSettings, wordsOf } from "@/domain/mails";
import type { Locale } from "@/i18n/config";
import { fill, type Dict } from "@/i18n/dict";

/** What both buying pages (one pack, the bundle) hand to the form. The hint quotes the letter's subject as the owner has it. */
export async function presentFormSetup(db: Q, locale: Locale, t: Dict["store"]) {
  const { subject } = wordsOf((await loadMailSettings(db)).texts.present, locale, { kinkija: "…", kingitus: "…" });
  return {
    locale,
    t,
    mailHint: fill(t.present.mailHint, { subject }),
    days: giftSendDays(),
    limits: { sender: GIFT_SENDER_MAX, message: GIFT_MESSAGE_MAX },
  };
}
