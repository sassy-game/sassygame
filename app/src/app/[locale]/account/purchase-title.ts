import type { paidOrdersOf } from "@/domain/orders";
import type { Locale } from "@/i18n/config";
import { fill, type Dict } from "@/i18n/dict";
import { pick, type I18n } from "@/i18n/field";
import { formatPriceShort } from "@/lib/money";

type Purchase = Pick<Awaited<ReturnType<typeof paidOrdersOf>>[number], "kind" | "bundle" | "packs" | "amountCents">;

/** What was bought, by name: "Kinkekaart 25 €", "Kingitus: Kolm maailma", "Julge veidi". */
export function purchaseTitle(o: Purchase, bundleTitle: I18n | undefined, locale: Locale, t: Dict["account"]["profile"]): string {
  if (o.kind === "gift_card") return fill(t.giftCard, { amount: formatPriceShort(o.amountCents, locale) });
  const title = pick(o.bundle ? bundleTitle : o.packs[0]?.title, locale);
  return o.kind === "present" ? fill(t.present, { title }) : title;
}
