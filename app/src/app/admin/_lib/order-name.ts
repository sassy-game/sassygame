import { pick, type I18n } from "@/i18n/field";

/** What an order was for, in a short list that knows only its own pack: a bundle and a gift card have none. */
export function orderName(kind: "packs" | "present" | "gift_card", packTitle: I18n | null): string {
  if (kind === "gift_card") return "Kinkekaart";
  const what = packTitle ? pick(packTitle, "et") : "Kolm maailma";
  return kind === "present" ? `Kingitus: ${what}` : what;
}
