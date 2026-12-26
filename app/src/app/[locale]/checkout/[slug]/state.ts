import type { CodeProblem } from "@/domain/discounts";

export type CheckoutError = CodeProblem | "consent" | "rate" | "notAvailable" | "provider" | "server";

/** What the checkout form shows. The amounts always come from the server (the pack row and the code row). */
export type CheckoutState = {
  /** The code as typed last. */
  code: string;
  /** The code that is applied to the totals below, or null. */
  applied: string | null;
  priceCents: number;
  discountCents: number;
  totalCents: number;
  error: CheckoutError | null;
};
