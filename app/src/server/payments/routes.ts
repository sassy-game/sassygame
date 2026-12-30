import type { Q } from "@/db/client";
import { isShortOrder, orderByReference, type Order } from "@/domain/orders";
import { logFailure } from "../log";
import type { PaymentProvider } from "./provider";
import { settle, type SettleResult } from "./settle";

// The provider's two ways back, without Next.js (tested with PGlite): the webhook (src/app/api/payments/notify/route.ts) and the
// payer's return (src/app/[locale]/checkout/return/page.tsx).

/** Called for an order that is paid, by this event or an earlier one: the purchase letter, which goes out once (server/mails/send.ts). */
export type OnPaid = (order: Order) => void;
const tell = (r: SettleResult, onPaid?: OnPaid) => {
  if (r.kind === "done" && (r.outcome === "paid" || r.outcome === "already")) onPaid?.(r.order);
};

/** Montonio's webhook bodies are a few hundred bytes. */
export const MAX_NOTIFY_BODY = 8 * 1024;

const json = (status: number, body: unknown): Response => Response.json(body, { status, headers: { "cache-control": "no-store" } });

/** The body as text, at most MAX_NOTIFY_BODY bytes, or null when it is longer (the stream is cancelled the moment it passes the limit). */
async function readBounded(request: Request): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > MAX_NOTIFY_BODY) return null;
  const reader = request.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_NOTIFY_BODY) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/**
 * POST /api/payments/notify. No sameOrigin check: it comes from the provider and is trusted only through its signature. 404 without
 * a provider that notifies (none, or the mock); 400 for a body or token that cannot be trusted; 503 when the database fails or a
 * token in doubt cannot be confirmed (Montonio retries); 200 for everything understood, an unknown reference included.
 */
export async function handleNotify(request: Request, deps: { db: Q; provider: PaymentProvider | null; now?: Date; onPaid?: OnPaid }): Promise<Response> {
  const { provider } = deps;
  if (!provider || provider.name === "mock") return json(404, { ok: false });
  let body: unknown;
  try {
    const raw = await readBounded(request);
    if (raw === null) return json(400, { ok: false });
    body = JSON.parse(raw);
  } catch {
    return json(400, { ok: false });
  }
  const verified = await provider.verifyNotification(body);
  if (!verified.ok) return json(verified.reason === "unconfirmed" ? 503 : 400, { ok: false });
  try {
    tell(await settle(deps.db, provider, verified.event, deps.now), deps.onPaid);
    return json(200, { ok: true });
  } catch (e) {
    logFailure("[payments] webhook: not settled", e);
    return json(503, { ok: false });
  }
}

/** Looks like an order reference of any prefix (only the owner's own order is ever shown, so the shape is all that is checked). */
const isReferenceShape = (ref: string | null): ref is string => typeof ref === "string" && /^[A-Z][A-Z0-9-]{1,15}\d{6,12}$/.test(ref);

/** "short": the money came, but the gift card no longer covered its part, so nothing was opened. */
export type ReturnView = { status: "paid" | "short" | "pending" | "failed" | "unknown"; order: Order | null };

const viewOf = (order: Order): ReturnView => ({
  status: isShortOrder(order) ? "short" : order.status === "paid" ? "paid" : order.status === "pending" ? "pending" : "failed",
  order,
});

/**
 * What the return page shows. With a provider token (Montonio's `order-token`) the token is verified and settled first (the
 * webhook may come before, after or never). Without one, `ref` names the order (the mock page sends the payer here with it). The
 * order itself is only shown to its owner (`userId`); anyone else gets the status alone, or nothing for a bare `ref`.
 */
export async function returnView(db: Q, provider: PaymentProvider | null, params: URLSearchParams, userId: string | null, now = new Date(), onPaid?: OnPaid): Promise<ReturnView> {
  const own = (order: Order | null): Order | null => (order && userId && order.userId === userId ? order : null);
  if (provider && provider.name !== "mock" && (params.has("order-token") || params.has("order_token"))) {
    const verified = await provider.verifyReturn(params);
    if (!verified.ok) return { status: verified.reason === "unconfirmed" ? "pending" : "unknown", order: null };
    try {
      const result = await settle(db, provider, verified.event, now);
      if (result.kind === "unknown") return { status: "unknown", order: null };
      tell(result, onPaid);
      const view = viewOf(result.order);
      // turned back at the bank or the card page: said at once. The order stays open, as Montonio still takes the money for it.
      const status = view.status === "pending" && verified.cancelled ? "failed" : view.status;
      return { status, order: own(view.order) };
    } catch (e) {
      logFailure("[payments] return: not settled", e);
      return { status: "pending", order: null };
    }
  }
  // the mock page and a 100 % discount send the payer here with ?ref=; only the owner's own order is shown, whoever sent it
  const ref = params.get("ref");
  if (!userId || !isReferenceShape(ref)) return { status: "unknown", order: null };
  const order = own(await orderByReference(db, ref));
  return order ? viewOf(order) : { status: "unknown", order: null };
}
