import type { Order } from "@/domain/orders";

// The payment provider interface. The checkout creates a pending order and asks the provider where to send the payer; the
// provider's notification (server to server) and the payer's return both come back as a verified PaymentEvent, which
// settle.ts applies to the order. Two providers: mock (an in-app test page, PAYMENT_PROVIDER=mock only) and Montonio.

/** reversed: the money is not (or no longer) ours. The bank refused a payment it had let through, or all of it was refunded. */
export type PaymentStatus = "paid" | "pending" | "failed" | "reversed";

/** How the buyer pays: through their own bank (a bank link) or by card. The bank comes first everywhere. */
export const PAYMENT_METHODS = ["bank", "card"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/** The method a form sent (field "method"); anything that is not one of the two is the bank. */
export const readMethod = (value: unknown): PaymentMethod => PAYMENT_METHODS.find((m) => m === value) ?? "bank";

/** What a provider vouches for about one order, after verification. */
export type PaymentEvent = {
  reference: string;
  status: PaymentStatus;
  /** What was paid, as the provider says; checked against the stored order (null: not readable, never paid). */
  amountCents: number | null;
  currency: string | null;
  /** The provider's own id of the order (Montonio's uuid), when it has one. */
  providerOrderId: string | null;
};

/** invalid: the message cannot be trusted (a 400 for a webhook); unconfirmed: in doubt and the provider did not answer (a 503: retry). */
export type Verified = { ok: true; event: PaymentEvent; /** Not paid, and the payer turned back on the provider's page. */ cancelled?: boolean } | { ok: false; reason: "invalid" | "unconfirmed" };

export type PaymentStart = {
  /** Where to send the payer: a path of ours (mock) or the provider's page (https). */
  redirectUrl: string;
  providerOrderId: string | null;
};

export type ProviderName = "mock" | "montonio";

export interface PaymentProvider {
  readonly name: ProviderName;
  /** This environment's order references start with it (MONTONIO_REFERENCE_PREFIX, default "SG-"). */
  readonly referencePrefix: string;
  /** What the store takes now, for the choice on the page; never empty and never a throw. In doubt it is the bank alone. */
  methods(): Promise<readonly PaymentMethod[]>;
  /**
   * Starts the payment of a pending order with the method the buyer chose. Throws when the provider refuses (a method the store
   * does not take included) or cannot be reached.
   */
  createPayment(order: Order, method: PaymentMethod): Promise<PaymentStart>;
  /** The provider's notification body (parsed JSON). */
  verifyNotification(body: unknown): Promise<Verified>;
  /** The payer's return to /<locale>/checkout/return (its query string). */
  verifyReturn(params: URLSearchParams): Promise<Verified>;
  /** What the provider says about an order now; null when it does not answer or knows nothing of it. Never a throw. */
  look(order: Pick<Order, "reference" | "providerOrderId">): Promise<PaymentEvent | null>;
}
