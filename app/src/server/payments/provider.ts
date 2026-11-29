import type { Order } from "@/domain/orders";

// The payment provider interface. The checkout creates a pending order and asks the provider where to send the payer; the
// provider's notification (server to server) and the payer's return both come back as a verified PaymentEvent, which
// settle.ts applies to the order. Two providers: mock (an in-app test page, PAYMENT_PROVIDER=mock only) and Montonio.

export type PaymentStatus = "paid" | "pending" | "failed";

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
export type Verified = { ok: true; event: PaymentEvent } | { ok: false; reason: "invalid" | "unconfirmed" };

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
  /** Starts the payment of a pending order. Throws when the provider refuses or cannot be reached. */
  createPayment(order: Order): Promise<PaymentStart>;
  /** The provider's notification body (parsed JSON). */
  verifyNotification(body: unknown): Promise<Verified>;
  /** The payer's return to /<locale>/checkout/return (its query string). */
  verifyReturn(params: URLSearchParams): Promise<Verified>;
}
