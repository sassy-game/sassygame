import type { Order } from "@/domain/orders";
import { isLocale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure, logNote } from "../log";
import { JwtError, signHs256, verifyHs256 } from "./jwt";
import type { PaymentEvent, PaymentProvider, PaymentStatus, Verified } from "./provider";

// Montonio's Stargate API, the parts a single-item order needs (adapted from MS Lab's integration):
// - every request is a JWT, HS256 with the store's secret key, carrying `accessKey`, `iat` and `exp` (10 minutes for a POST, an
//   hour for a GET); a POST body is { "data": "<jwt>" }, a GET carries "Authorization: Bearer <jwt>";
// - POST /orders creates the order: merchantReference (ours, SG-<number>, a new one for every attempt), returnUrl,
//   notificationUrl, grandTotal and payment.amount in euros (a number with at most two decimals), currency EUR, locale, and
//   payment.method "paymentInitiation" with no preferredProvider (Montonio's page lists the banks) and
//   methodOptions.paymentDescription "SASSYGAME <reference>". No paymentReference: banks check it strictly;
// - the webhook (POST notificationUrl { orderToken }) and the return (returnUrl?order-token=…) carry the same signed order token,
//   in any order; GET /orders/:uuid answers what Montonio itself believes (used when a token is in doubt: another accessKey, or
//   expired beyond a minute's tolerance).
// MONTONIO_ENV "live" or "production" is the live store; anything else (or unset) the sandbox. Without both keys there is no
// Montonio. Logs carry no key, no token, no address.

export const LIVE_BASE = "https://stargate.montonio.com/api";
export const SANDBOX_BASE = "https://sandbox-stargate.montonio.com/api";
export const REQUEST_TIMEOUT_MS = 15_000;
const POST_TOKEN_SEC = 600;
const GET_TOKEN_SEC = 3600;
const CLOCK_TOLERANCE_SEC = 60;

/** Montonio's paymentStatus in our words: PAID is paid; ABANDONED, VOIDED, CANCELLED, FAILED are failed; anything else changes nothing. */
export function mapMontonioStatus(raw: unknown): PaymentStatus {
  switch ((typeof raw === "string" ? raw : "").trim().toUpperCase()) {
    case "PAID":
      return "paid";
    case "ABANDONED":
    case "VOIDED":
    case "CANCELLED":
    case "FAILED":
      return "failed";
    default:
      return "pending";
  }
}

/**
 * Euros as Montonio writes them (a number 6.9, or in GET /orders a string "6.90") in cents; null when it is no amount. Exact: a
 * third decimal is no amount, never rounded into one that would pass the check.
 */
export function toCents(euros: unknown): number | null {
  const n = typeof euros === "number" ? euros : typeof euros === "string" && /^\d+(\.\d{1,2})?$/.test(euros.trim()) ? Number(euros) : Number.NaN;
  if (!Number.isFinite(n) || n < 0) return null;
  const cents = Math.round(n * 100);
  if (!Number.isSafeInteger(cents)) return null;
  return Math.abs(n * 100 - cents) < 1e-6 ? cents : null;
}

/** Cents as the euros Montonio takes (690 → 6.9). */
export const toEuros = (cents: number): number => Math.round(cents) / 100;

export type MontonioConfig = { accessKey: string; secretKey: string; baseUrl: string; live: boolean };

type MontonioEnv = { MONTONIO_ACCESS_KEY?: string; MONTONIO_SECRET_KEY?: string; MONTONIO_ENV?: string };

/** The store, or null when a key is missing (one key alone is noted by name). */
export function montonioConfig(env: MontonioEnv): MontonioConfig | null {
  const accessKey = env.MONTONIO_ACCESS_KEY?.trim();
  const secretKey = env.MONTONIO_SECRET_KEY?.trim();
  if (!accessKey !== !secretKey) logNote("[payments] only one of MONTONIO_ACCESS_KEY and MONTONIO_SECRET_KEY is set: Montonio is off");
  if (!accessKey || !secretKey) return null;
  const mode = env.MONTONIO_ENV?.trim().toLowerCase();
  const live = mode === "live" || mode === "production";
  return { accessKey, secretKey, baseUrl: live ? LIVE_BASE : SANDBOX_BASE, live };
}

export class MontonioError extends Error {
  constructor(
    readonly op: "create" | "fetch",
    readonly code: "unreachable" | "rejected" | "bad_response",
    readonly status?: number,
  ) {
    super(`Montonio ${op} ${code}`);
    this.name = "MontonioError";
  }
}

export type OrderRequest = { reference: string; amountCents: number; locale: string; returnUrl: string; notificationUrl: string };

/** An order token's facts (the webhook's `orderToken`, the return's `order-token`). */
export type OrderToken = {
  uuid: string;
  accessKey: string | null;
  reference: string;
  status: PaymentStatus;
  amountCents: number | null;
  currency: string | null;
  /** Past its exp by more than the tolerance: confirmed with GET /orders/:uuid before use. */
  expired: boolean;
};

export type OrderSnapshot = { uuid: string; reference: string; status: PaymentStatus; amountCents: number | null; currency: string | null };

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const UUID = /^[A-Za-z0-9-]{1,100}$/;

/** The client of one store. `fetchImpl` and `clock` are for the tests. Every call has a 15 s limit and refuses redirects. */
export function montonioClient(config: MontonioConfig, fetchImpl: typeof fetch = (input, init) => fetch(input, init), clock: () => number = () => Date.now()) {
  const nowSec = () => Math.floor(clock() / 1000);

  async function call(op: "create" | "fetch", url: string, init: RequestInit): Promise<{ status: number; body: string }> {
    try {
      const res = await fetchImpl(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      return { status: res.status, body: await res.text() };
    } catch {
      throw new MontonioError(op, "unreachable");
    }
  }

  return {
    accessKey: config.accessKey,

    /** POST /orders: Montonio's uuid and the page to send the payer to. Throws a MontonioError. */
    async createOrder(order: OrderRequest): Promise<{ uuid: string; paymentUrl: string }> {
      if (!Number.isInteger(order.amountCents) || order.amountCents <= 0) throw new RangeError("amountCents must be a positive whole number");
      const amount = toEuros(order.amountCents);
      const claims = {
        accessKey: config.accessKey,
        merchantReference: order.reference,
        returnUrl: order.returnUrl,
        notificationUrl: order.notificationUrl,
        currency: "EUR",
        grandTotal: amount,
        locale: order.locale,
        payment: { method: "paymentInitiation", amount, currency: "EUR", methodOptions: { paymentDescription: `SASSYGAME ${order.reference}` } },
      };
      const data = signHs256(claims, config.secretKey, { expiresInSeconds: POST_TOKEN_SEC, nowSec: nowSec() });
      const res = await call("create", `${config.baseUrl}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ data }),
      });
      if (res.status < 200 || res.status >= 300) throw new MontonioError("create", "rejected", res.status);
      let body: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(res.body);
        if (typeof parsed !== "object" || parsed === null) throw new Error("not an object");
        body = parsed as Record<string, unknown>;
      } catch {
        throw new MontonioError("create", "bad_response");
      }
      const uuid = text(body.uuid);
      const paymentUrl = text(body.paymentUrl);
      if (!uuid || !paymentUrl.startsWith("https://")) throw new MontonioError("create", "bad_response");
      return { uuid, paymentUrl };
    },

    /** GET /orders/:uuid, or null on anything at all (no answer, a refusal, no order): never a throw. */
    async fetchOrder(uuid: string): Promise<OrderSnapshot | null> {
      const id = uuid.trim();
      if (!UUID.test(id)) return null;
      const bearer = signHs256({ accessKey: config.accessKey }, config.secretKey, { expiresInSeconds: GET_TOKEN_SEC, nowSec: nowSec() });
      let res: { status: number; body: string };
      try {
        res = await call("fetch", `${config.baseUrl}/orders/${encodeURIComponent(id)}`, { headers: { accept: "application/json", authorization: `Bearer ${bearer}` } });
      } catch (e) {
        logFailure("[payments] GET /orders: no answer", e);
        return null;
      }
      if (res.status !== 200) {
        logNote(`[payments] GET /orders: HTTP ${res.status}`);
        return null;
      }
      try {
        const body = JSON.parse(res.body) as Record<string, unknown> | null;
        if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
        return {
          uuid: text(body.uuid) || id,
          reference: text(body.merchantReference),
          status: mapMontonioStatus(body.paymentStatus),
          amountCents: toCents(body.grandTotal),
          currency: text(body.currency) || null,
        };
      } catch {
        return null;
      }
    },

    /** The facts of an order token. Throws a JwtError when it cannot be trusted. */
    verifyOrderToken(token: string): OrderToken {
      const { claims, expired } = verifyHs256<Record<string, unknown>>(token, config.secretKey, { toleranceSec: CLOCK_TOLERANCE_SEC, nowSec: nowSec() });
      const reference = text(claims.merchantReference);
      if (!reference) throw new JwtError("payload");
      return {
        uuid: text(claims.uuid),
        accessKey: text(claims.accessKey) || null,
        reference,
        status: mapMontonioStatus(claims.paymentStatus),
        amountCents: toCents(claims.grandTotal),
        currency: text(claims.currency) || null,
        expired,
      };
    },
  };
}

export type MontonioClient = ReturnType<typeof montonioClient>;

/**
 * Montonio as the app's payment provider. A token is trusted as it is when it names our access key and is not expired; otherwise
 * (in doubt) Montonio is asked with GET /orders/:uuid and its answer is used, and no answer is "unconfirmed".
 */
export function montonioProvider(opts: { client: MontonioClient; referencePrefix: string; siteUrl: string }): PaymentProvider {
  const { client, siteUrl } = opts;

  async function verifyToken(raw: string): Promise<Verified> {
    let token: OrderToken;
    try {
      token = client.verifyOrderToken(raw);
    } catch (e) {
      logNote(`[payments] an order token that cannot be verified (${e instanceof JwtError ? e.code : "error"})`);
      return { ok: false, reason: "invalid" };
    }
    const event: PaymentEvent = { reference: token.reference, status: token.status, amountCents: token.amountCents, currency: token.currency, providerOrderId: token.uuid || null };
    const doubt = token.accessKey !== client.accessKey || token.expired;
    if (!doubt || token.status === "pending") return { ok: true, event };
    const snapshot = token.uuid ? await client.fetchOrder(token.uuid) : null;
    if (!snapshot) return { ok: false, reason: "unconfirmed" };
    if (snapshot.reference !== token.reference) return { ok: false, reason: "invalid" };
    return { ok: true, event: { ...event, status: snapshot.status, amountCents: snapshot.amountCents, currency: snapshot.currency, providerOrderId: snapshot.uuid } };
  }

  return {
    name: "montonio",
    referencePrefix: opts.referencePrefix,

    async createPayment(order: Order) {
      const locale = isLocale(order.locale) ? order.locale : "et";
      const created = await client.createOrder({
        reference: order.reference,
        amountCents: order.amountCents,
        locale,
        returnUrl: `${siteUrl}${routes.checkoutReturn(locale)}`,
        notificationUrl: `${siteUrl}/api/payments/notify`,
      });
      return { redirectUrl: created.paymentUrl, providerOrderId: created.uuid };
    },

    async verifyNotification(body: unknown) {
      const raw = typeof body === "object" && body !== null ? (body as { orderToken?: unknown }).orderToken : undefined;
      return verifyToken(typeof raw === "string" ? raw : "");
    },

    async verifyReturn(params: URLSearchParams) {
      return verifyToken(params.get("order-token") ?? params.get("order_token") ?? "");
    },
  };
}
