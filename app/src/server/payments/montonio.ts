import type { Order } from "@/domain/orders";
import { isLocale } from "@/i18n/config";
import { routes } from "@/lib/routes";
import { logFailure, logNote } from "../log";
import { JwtError, signHs256, verifyHs256 } from "./jwt";
import { PAYMENT_METHODS, type PaymentEvent, type PaymentMethod, type PaymentProvider, type PaymentStatus, type Verified } from "./provider";

// Montonio's Stargate API, the parts a single-item order needs:
// - every request is a JWT, HS256 with the store's secret key, carrying `accessKey`, `iat` and `exp` (10 minutes for a POST, an
//   hour for a GET); a POST body is { "data": "<jwt>" }, a GET carries "Authorization: Bearer <jwt>";
// - POST /orders creates the order: merchantReference (ours, SG-<number>, a new one for every attempt), returnUrl,
//   notificationUrl, grandTotal and payment.amount in euros (a number with at most two decimals), currency EUR, locale, and
//   payment.method: "paymentInitiation" (a bank link) with no preferredProvider (Montonio's page lists the banks) and
//   methodOptions.paymentDescription "SASSYGAME <reference>" (no paymentReference: banks check it strictly), or "cardPayments",
//   which has no options; Google Pay and Apple Pay are inside it and are switched on together with it;
// - GET /stores/payment-methods lists what the store has switched on, by the same names; what is off is not in the list;
// - the webhook (POST notificationUrl { orderToken }) and the return (returnUrl?order-token=…) carry the same signed order token,
//   in any order; GET /orders/:uuid answers what Montonio itself believes (used when a token is in doubt: another accessKey, or
//   expired beyond a minute's tolerance).
// MONTONIO_ENV "live" or "production" is the live store; anything else (or unset) the sandbox. Without both keys there is no
// Montonio. Logs carry no key, no token, no address; a refused order is logged with Montonio's own reason.

export const LIVE_BASE = "https://stargate.montonio.com/api";
export const SANDBOX_BASE = "https://sandbox-stargate.montonio.com/api";
export const REQUEST_TIMEOUT_MS = 15_000;
/** The list of methods is asked while a checkout page is being made, so it may not hold the page up. */
const METHODS_TIMEOUT_MS = 3_000;
const METHODS_FRESH_MS = 10 * 60_000;
const METHODS_RETRY_MS = 60_000;
const POST_TOKEN_SEC = 600;
const GET_TOKEN_SEC = 3600;
const CLOCK_TOLERANCE_SEC = 60;

/**
 * Montonio's paymentStatus in our words: PAID is paid; ABANDONED, CANCELLED, FAILED are failed; VOIDED (the bank refused a payment
 * that was PAID) and REFUNDED (all of it) are reversed; anything else changes nothing, a part of the money given back included.
 */
export function mapMontonioStatus(raw: unknown): PaymentStatus {
  switch ((typeof raw === "string" ? raw : "").trim().toUpperCase()) {
    case "PAID":
      return "paid";
    case "ABANDONED":
    case "CANCELLED":
    case "FAILED":
      return "failed";
    case "VOIDED":
    case "REFUNDED":
      return "reversed";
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

/** Three base64url parts joined by dots: a JSON Web Token. */
const JWT_SHAPE = /eyJ[\w-]+\.[\w-]+\.[\w-]*/g;

/** Why Montonio refused, on one short line: "HTTP 400: notificationUrl must be a valid non-local URL". A token echoed back is taken out. */
export function refusalText(status: number, body: string): string {
  let said: unknown = body;
  try {
    const parsed = JSON.parse(body) as { message?: unknown; error?: unknown } | null;
    said = parsed?.message ?? parsed?.error ?? "";
  } catch {
    // not JSON: the text itself
  }
  const line = (Array.isArray(said) ? said.join("; ") : typeof said === "string" ? said : "").replace(JWT_SHAPE, "[jwt]").replace(/\s+/g, " ").trim().slice(0, 200);
  return line ? `HTTP ${status}: ${line}` : `HTTP ${status}`;
}

/**
 * Where Montonio sends its notices. It refuses an order whose address is on this machine, so a local site names one that leads
 * nowhere (".invalid" never resolves): there the payer's return settles the order.
 */
export function notificationUrl(siteUrl: string): string {
  const { hostname } = new URL(siteUrl);
  const local = hostname === "localhost" || hostname.endsWith(".localhost") || hostname === "127.0.0.1" || hostname === "[::1]";
  return `${local ? "https://sassygame-local.invalid" : siteUrl}/api/payments/notify`;
}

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

/** Our two methods by Montonio's names. */
const METHOD_NAMES: Record<PaymentMethod, string> = { bank: "paymentInitiation", card: "cardPayments" };

export type OrderRequest = { reference: string; amountCents: number; method: PaymentMethod; locale: string; returnUrl: string; notificationUrl: string };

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

export type OrderSnapshot = {
  uuid: string;
  reference: string;
  status: PaymentStatus;
  amountCents: number | null;
  currency: string | null;
  /** Every try to pay this order was cancelled by the payer (the order itself stays PENDING until it expires). */
  cancelled: boolean;
};

const text = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
const UUID = /^[A-Za-z0-9-]{1,100}$/;

/** An order's tries to pay (paymentIntents): were there any, and are they all CANCELED? */
const allCancelled = (intents: unknown): boolean =>
  Array.isArray(intents) && intents.length > 0 && intents.every((i) => /^CANCELL?ED$/i.test(text((i as { status?: unknown } | null)?.status)));

/** The client of one store. `fetchImpl` and `clock` are for the tests. Every call has a 15 s limit and refuses redirects. */
export function montonioClient(config: MontonioConfig, fetchImpl: typeof fetch = (input, init) => fetch(input, init), clock: () => number = () => Date.now()) {
  const nowSec = () => Math.floor(clock() / 1000);

  async function call(op: "create" | "fetch", url: string, init: RequestInit, timeoutMs = REQUEST_TIMEOUT_MS): Promise<{ status: number; body: string }> {
    try {
      const res = await fetchImpl(url, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(timeoutMs) });
      return { status: res.status, body: await res.text() };
    } catch {
      throw new MontonioError(op, "unreachable");
    }
  }

  /** A signed GET: the JSON object it answers, or null on anything at all (no answer, a refusal, no object). `what` is for the log. */
  async function get(path: string, what: string, timeoutMs?: number): Promise<Record<string, unknown> | null> {
    const bearer = signHs256({ accessKey: config.accessKey }, config.secretKey, { expiresInSeconds: GET_TOKEN_SEC, nowSec: nowSec() });
    let res: { status: number; body: string };
    try {
      res = await call("fetch", `${config.baseUrl}${path}`, { headers: { accept: "application/json", authorization: `Bearer ${bearer}` } }, timeoutMs);
    } catch (e) {
      logFailure(`[payments] GET ${what}: no answer`, e);
      return null;
    }
    if (res.status !== 200) {
      logNote(`[payments] GET ${what}: HTTP ${res.status}`);
      return null;
    }
    try {
      const body: unknown = JSON.parse(res.body);
      return typeof body === "object" && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  return {
    accessKey: config.accessKey,
    /** Which store this is, sandbox and live apart: the key of what is remembered about it. */
    store: `${config.baseUrl} ${config.accessKey}`,
    now: clock,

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
        payment: {
          method: METHOD_NAMES[order.method],
          amount,
          currency: "EUR",
          ...(order.method === "bank" ? { methodOptions: { paymentDescription: `SASSYGAME ${order.reference}` } } : {}),
        },
      };
      const data = signHs256(claims, config.secretKey, { expiresInSeconds: POST_TOKEN_SEC, nowSec: nowSec() });
      const res = await call("create", `${config.baseUrl}/orders`, {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({ data }),
      });
      if (res.status < 200 || res.status >= 300) {
        logNote(`[payments] Montonio refused an order: ${refusalText(res.status, res.body)}`);
        throw new MontonioError("create", "rejected", res.status);
      }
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
      const body = await get(`/orders/${encodeURIComponent(id)}`, "/orders");
      if (!body) return null;
      return {
        uuid: text(body.uuid) || id,
        reference: text(body.merchantReference),
        status: mapMontonioStatus(body.paymentStatus),
        amountCents: toCents(body.grandTotal),
        currency: text(body.currency) || null,
        cancelled: allCancelled(body.paymentIntents),
      };
    },

    /** GET /stores/payment-methods: which of our methods the store has switched on (it may be none), or null without a readable answer. */
    async fetchMethods(): Promise<PaymentMethod[] | null> {
      const list = (await get("/stores/payment-methods", "/stores/payment-methods", METHODS_TIMEOUT_MS))?.paymentMethods;
      if (typeof list !== "object" || list === null) return null;
      return PAYMENT_METHODS.filter((m) => Boolean((list as Record<string, unknown>)[METHOD_NAMES[m]]));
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

/** What a store was last heard to take, and when to ask again. */
type Known = Map<string, { methods: readonly PaymentMethod[]; askAgainAt: number }>;
/** This process's memory of it: a provider is made anew for every request. */
const knownMethods: Known = new Map();

/**
 * Montonio as the app's payment provider. A token is trusted as it is when it names our access key and is not expired; otherwise
 * (in doubt) Montonio is asked with GET /orders/:uuid and its answer is used, and no answer is "unconfirmed".
 */
export function montonioProvider(opts: { client: MontonioClient; referencePrefix: string; siteUrl: string; known?: Known }): PaymentProvider {
  const { client, siteUrl, known = knownMethods } = opts;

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

    // Asked once in ten minutes. While Montonio does not answer, the last answer stands (without one: the bank alone, as a
    // card that may not work is worse than none) and it is asked again a minute later.
    async methods() {
      const last = known.get(client.store);
      if (last && client.now() < last.askAgainAt) return last.methods;
      const heard = await client.fetchMethods();
      const methods: readonly PaymentMethod[] = heard ? (heard.length ? heard : ["bank"]) : (last?.methods ?? ["bank"]);
      known.set(client.store, { methods, askAgainAt: client.now() + (heard ? METHODS_FRESH_MS : METHODS_RETRY_MS) });
      return methods;
    },

    async createPayment(order: Order, method: PaymentMethod) {
      const locale = isLocale(order.locale) ? order.locale : "et";
      const created = await client.createOrder({
        reference: order.reference,
        amountCents: order.amountCents,
        method,
        locale,
        returnUrl: `${siteUrl}${routes.checkoutReturn(locale)}`,
        notificationUrl: notificationUrl(siteUrl),
      });
      return { redirectUrl: created.paymentUrl, providerOrderId: created.uuid };
    },

    async verifyNotification(body: unknown) {
      const raw = typeof body === "object" && body !== null ? (body as { orderToken?: unknown }).orderToken : undefined;
      return verifyToken(typeof raw === "string" ? raw : "");
    },

    // A payer who turned back returns with PENDING, the same word as one whose bank takes its time (seen in the sandbox,
    // 30.12.2026): the order itself tells them apart, and whether it was paid since the token was made. No answer: still pending.
    async verifyReturn(params: URLSearchParams) {
      const verified = await verifyToken(params.get("order-token") ?? params.get("order_token") ?? "");
      if (!verified.ok || verified.event.status !== "pending" || !verified.event.providerOrderId) return verified;
      const order = await client.fetchOrder(verified.event.providerOrderId);
      if (!order || order.reference !== verified.event.reference) return verified;
      const event = { ...verified.event, status: order.status, amountCents: order.amountCents, currency: order.currency };
      return { ok: true, event, cancelled: order.status === "pending" && order.cancelled };
    },

    async look(order) {
      const seen = order.providerOrderId ? await client.fetchOrder(order.providerOrderId) : null;
      if (!seen || seen.reference !== order.reference) return null;
      return { reference: seen.reference, status: seen.status, amountCents: seen.amountCents, currency: seen.currency, providerOrderId: seen.uuid };
    },
  };
}
