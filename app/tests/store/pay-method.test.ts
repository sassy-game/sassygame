import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";
import { CheckoutForm } from "@/app/[locale]/checkout/checkout-form";
import { PayMethod } from "@/app/[locale]/checkout/pay-method";
import { plainCheckout } from "@/app/[locale]/checkout/state";
import { PresentForm } from "@/app/[locale]/gift/_shared/present-form";
import { GiftForm } from "@/app/[locale]/gift-card/gift-form";
import { LOCALES } from "@/i18n/config";
import { getDict } from "@/i18n/dict";
import type { PaymentMethod } from "@/server/payments/provider";

const t = getDict("et").store;
const both: readonly PaymentMethod[] = ["bank", "card"];
const bankOnly: readonly PaymentMethod[] = ["bank"];

/** The form's "method" fields as the page has them: type, value, and the one that is chosen. */
const fields = (html: string) =>
  [...html.matchAll(/<input[^>]*name="method"[^>]*>/g)].map(([tag]) => ({ type: /type="(\w+)"/.exec(tag)?.[1], value: /value="(\w+)"/.exec(tag)?.[1], chosen: tag.includes("checked") }));

const choice = (methods: readonly PaymentMethod[], value: PaymentMethod = "bank") => renderToStaticMarkup(createElement(PayMethod, { methods, value, onChange: vi.fn(), t: t.checkout }));

/** Every checkout, as its page renders it for a store that takes `methods`. */
const forms: Record<string, (methods: readonly PaymentMethod[]) => string> = {
  "a pack": (methods) => renderToStaticMarkup(createElement(CheckoutForm, { action: vi.fn(), initial: plainCheckout(690), locale: "et", t: t.checkout, methods })),
  "the bundle": (methods) => renderToStaticMarkup(createElement(CheckoutForm, { action: vi.fn(), initial: plainCheckout(1490), locale: "et", t: t.checkout, methods, bundle: true })),
  "a gift card": (methods) =>
    renderToStaticMarkup(createElement(GiftForm, { action: vi.fn(), locale: "et", amounts: [1000, 2000], methods, days: { min: "2027-01-05", max: "2027-03-05" }, limits: { sender: 60, message: 300 }, signedIn: true, t: t.gift, c: t.checkout })),
  "a present": (methods) => renderToStaticMarkup(createElement(PresentForm, { action: vi.fn(), locale: "et", priceCents: 690, methods, mailHint: "x", days: { min: "2027-01-05", max: "2027-03-05" }, limits: { sender: 60, message: 300 }, t })),
};

describe("bank link or card", () => {
  for (const [name, form] of Object.entries(forms)) {
    test(`${name}: a store with cards gives the choice, the bank chosen first`, () => {
      const html = form(both);
      expect(fields(html)).toEqual([
        { type: "radio", value: "bank", chosen: true },
        { type: "radio", value: "card", chosen: false },
      ]);
      expect(html).toContain(t.checkout.methodCard);
    });

    test(`${name}: a store without cards says nothing of them and pays through the bank`, () => {
      const html = form(bankOnly);
      expect(fields(html)).toEqual([{ type: "hidden", value: "bank", chosen: false }]);
      expect(html).not.toContain(t.checkout.methodCard);
      expect(html).not.toContain("Visa");
    });
  }

  test("nothing to pay, nothing to choose: a gift card that covers all of it", () => {
    const initial = { ...plainCheckout(690), giftCardCents: 690, toPayCents: 0, card: { code: "SG-CARD", leftCents: 310 } };
    const html = renderToStaticMarkup(createElement(CheckoutForm, { action: vi.fn(), initial, locale: "et", t: t.checkout, methods: both }));
    expect(fields(html)).toEqual([]);
  });

  test("a card chosen earlier falls back to the bank when the store has stopped taking cards", () => {
    expect(choice(both, "card")).toContain(t.checkout.methodCardHint);
    expect(fields(choice(bankOnly, "card"))).toEqual([{ type: "hidden", value: "bank", chosen: false }]);
    expect(choice([])).toBe("");
  });

  test("the choice is in every language", () => {
    for (const locale of LOCALES) {
      const c = getDict(locale).store.checkout;
      const html = renderToStaticMarkup(createElement(PayMethod, { methods: both, value: "card", onChange: vi.fn(), t: c }));
      for (const words of [c.method, c.methodBank, c.methodCard, c.methodCardHint]) expect(html).toContain(words);
    }
  });
});
