import type { GiftField } from "@/domain/gift-cards";

/** What the buying form shows after a try: the fields that are wrong, or why the payment did not start. */
export type GiftState = { fields: GiftField[]; error: "off" | "rate" | "notAvailable" | "provider" | "server" | null };
