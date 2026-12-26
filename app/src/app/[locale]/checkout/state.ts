import type { CheckoutProblem } from "@/domain/orders";

export type CheckoutError = CheckoutProblem | "giftOnly" | "changed" | "consent" | "rate" | "notAvailable" | "provider" | "server";

/** What a checkout form shows. The amounts always come from the server (the pack, the code and the gift card in the database). */
export type CheckoutState = {
  /** What was typed last and does not count: shown again beside the error. */
  typed: string;
  /** The discount code that counts, or null. */
  code: string | null;
  /** The gift card that pays, and what stays on it afterwards; null: none. */
  card: { code: string; leftCents: number } | null;
  priceCents: number;
  discountCents: number;
  giftCardCents: number;
  /** What is left to pay with money. */
  toPayCents: number;
  error: CheckoutError | null;
};

export const plainCheckout = (priceCents: number): CheckoutState => ({
  typed: "",
  code: null,
  card: null,
  priceCents,
  discountCents: 0,
  giftCardCents: 0,
  toPayCents: priceCents,
  error: null,
});
