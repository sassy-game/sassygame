import type { Order } from "@/domain/orders";
import { isLocale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import type { PaymentProvider } from "./provider";

// The test provider (PAYMENT_PROVIDER=mock only, see index.ts): the payer is sent to our own page /<locale>/checkout/mock/<reference>,
// clearly labelled as a test, where "Pay (test)" marks the order paid and "Cancel" cancels it (server actions on that page). It
// takes no money and sends no notifications, so there is nothing to verify: a notification or a return token is never one of its.

export function mockProvider(opts: { referencePrefix: string }): PaymentProvider {
  return {
    name: "mock",
    referencePrefix: opts.referencePrefix,
    async createPayment(order: Order) {
      const locale = isLocale(order.locale) ? order.locale : "et";
      return { redirectUrl: routes.checkoutMock(locale, order.reference), providerOrderId: null };
    },
    async verifyNotification() {
      return { ok: false, reason: "invalid" } as const;
    },
    async verifyReturn() {
      return { ok: false, reason: "invalid" } as const;
    },
  };
}
