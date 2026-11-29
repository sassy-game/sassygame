import type { Db } from "@/db/client";
import * as schema from "@/db/schema";

let n = 0;

/** Inserts an order (defaults: paid, 6,90 €) for a pack. */
export async function makeOrder(db: Db, over: Partial<typeof schema.orders.$inferInsert> & { packId: string }) {
  n += 1;
  const [row] = await db
    .insert(schema.orders)
    .values({
      reference: `T-${n}-${Math.random().toString(36).slice(2, 8)}`,
      email: `buyer${n}@example.com`,
      priceCents: 690,
      amountCents: 690,
      status: "paid",
      provider: "mock",
      paidAt: new Date(),
      ...over,
    })
    .returning();
  return row;
}

export async function makeCreator(db: Db, over: Partial<typeof schema.creators.$inferInsert> = {}) {
  n += 1;
  const [row] = await db
    .insert(schema.creators)
    .values({ name: `Creator ${n}`, slug: `creator-${n}-${Math.random().toString(36).slice(2, 6)}`, commissionPercent: 10, ...over })
    .returning();
  return row;
}

/** A pack form as the admin page sends it (formObject shape). */
export const packForm = (over: Record<string, unknown> = {}) => ({
  slug: `pack-${++n}`,
  kind: "questions",
  title: { et: "Pakk", en: "", ru: "" },
  tagline: {},
  description: {},
  usage: {},
  intensity: "2",
  price: "6,90",
  previewCount: "2",
  accent: "#e8a0b4",
  status: "draft",
  coverKey: "",
  ...over,
});
