import { after } from "next/server";
import { getDb } from "@/db/client";
import type { Order } from "@/domain/orders";
import { sendPaidMails } from "./send";

/** The purchase letter (and a bought gift card's or present's own), once the answer to the buyer (or to the payment provider) is on its way: nobody waits for it. */
export function letterAfterPaid(order: Pick<Order, "id">): void {
  after(async () => {
    await sendPaidMails(getDb(), order.id);
  });
}
