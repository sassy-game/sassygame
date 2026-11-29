import { getDb } from "@/db/client";
import { paymentProvider } from "@/server/payments";
import { handleNotify } from "@/server/payments/routes";

// Montonio's webhook. Exempt from the staging gate (src/proxy.ts) and from sameOrigin: it is verified by its JWT instead.
export async function POST(request: Request) {
  return handleNotify(request, { db: getDb(), provider: paymentProvider() });
}
