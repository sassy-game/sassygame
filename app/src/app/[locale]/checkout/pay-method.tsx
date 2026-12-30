import { Segment } from "@/components/site/segment";
import type { Dict } from "@/i18n/dict";
import type { PaymentMethod } from "@/server/payments/provider";

/**
 * Bank link or card, above the pay button of every checkout (a pack, the bundle, a gift card, a present). `methods` is what the
 * store takes now: with one there is nothing to choose, and it goes along unseen.
 */
export function PayMethod({ methods, value, onChange, t }: { methods: readonly PaymentMethod[]; value: PaymentMethod; onChange: (method: PaymentMethod) => void; t: Dict["store"]["checkout"] }) {
  if (methods.length < 2) return methods.length ? <input type="hidden" name="method" value={methods[0]} /> : null;
  // what was chosen earlier may not be on offer any more
  const chosen = methods.includes(value) ? value : methods[0];
  const about = {
    bank: { value: "bank", label: t.methodBank, icon: "bank" },
    card: { value: "card", label: t.methodCard, icon: "card" },
  } as const;
  return <Segment name="method" legend={t.method} options={methods.map((m) => about[m])} value={chosen} onChange={onChange} hint={chosen === "card" ? t.methodCardHint : t.methodBankHint} />;
}
