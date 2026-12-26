import type { Q } from "@/db/client";
import { checkCode, normalizeCode } from "@/domain/discounts";
import { normalizeGiftCode } from "@/domain/gift-cards";
import { quote, type Quote } from "@/domain/orders";
import { plainCheckout, type CheckoutState } from "./state";

type Item = { priceCents: number; packIds: readonly string[]; userId: string };

/**
 * A checkout form as it came in: one field takes a discount code or a gift card (`typed`), the hidden ones carry what
 * counts already, and "Eemalda" takes one of those away (intent dropCode / dropCard). Everything is looked up again and
 * every amount worked out here. What does not work comes back with its error, and what counted before still counts.
 * `codes: false` (the bundle): gift cards only.
 */
export async function readCheckout(db: Q, item: Item, form: FormData, { codes }: { codes: boolean }, now = new Date()): Promise<CheckoutState> {
  const text = (name: string) => String(form.get(name) ?? "").trim().slice(0, 60);
  const intent = form.get("intent");
  const had = { code: codes && intent !== "dropCode" ? text("code") : "", card: intent !== "dropCard" ? text("card") : "" };
  const typed = intent === "dropCode" || intent === "dropCard" ? "" : text("typed");

  const plain = plainCheckout(item.priceCents);
  const shown = (q: Quote): CheckoutState => ({
    ...plain,
    code: q.code,
    card: q.card,
    priceCents: q.priceCents,
    discountCents: q.discountCents,
    giftCardCents: q.giftCardCents,
    toPayCents: q.toPayCents,
  });

  const kind = typed ? await kindOf(db, typed, codes, now) : null;
  const q = kind === "none" ? null : await quote(db, item, kind ? { ...had, [kind]: typed } : had, now);
  if (q?.ok) return shown(q);
  const error = q ? q.problem : "giftOnly";
  if (kind) {
    const before = await quote(db, item, had, now);
    if (before.ok) return { ...shown(before), typed, error };
  }
  return { ...plain, typed, error };
}

/**
 * The checkout as a letter's button opens it, with its discount code in the address. Opening a page is as good a way to
 * try codes as the form is, so it counts against the same limit (`allowed`). A gift card is money and is never read from
 * an address.
 */
export async function linkedCheckout(db: Q, item: Item, given: unknown, allowed: () => Promise<boolean>, now = new Date()): Promise<CheckoutState> {
  const plain = plainCheckout(item.priceCents);
  const code = typeof given === "string" ? given.trim().slice(0, 60) : "";
  if (!code || normalizeGiftCode(code) !== null) return plain;
  if (!(await allowed())) return { ...plain, typed: code, error: "rate" };
  const form = new FormData();
  form.set("typed", code);
  return readCheckout(db, item, form, { codes: true }, now);
}

/** Is it a gift card or a discount code? The two look different; a discount code that looks like a gift card stays one. */
async function kindOf(db: Q, typed: string, codes: boolean, now: Date): Promise<"code" | "card" | "none"> {
  const cardLike = normalizeGiftCode(typed) !== null;
  if (!codes) return cardLike ? "card" : "none";
  if (!cardLike) return "code";
  const code = await checkCode(db, normalizeCode(typed), now);
  return code.ok || code.problem !== "unknown" ? "code" : "card";
}
