import { DEFAULT_REFERENCE_PREFIX, isReferencePrefix } from "@/domain/orders";
import { serverEnv, type ServerEnv } from "../env";
import { logNote } from "../log";
import { mockProvider } from "./mock";
import { montonioClient, montonioConfig, montonioProvider } from "./montonio";
import type { PaymentMethod, PaymentProvider } from "./provider";

// Which payment provider this process uses, from the environment (src/server/env.ts):
// - PAYMENT_PROVIDER=mock (exactly): the in-app test page. Never a fallback, never chosen any other way. As a safety net it is also
//   refused on a production build without SITE_GATE (a public site): there it would hand out paid packs for free.
// - PAYMENT_PROVIDER unset or "montonio": Montonio, when both MONTONIO_ACCESS_KEY and MONTONIO_SECRET_KEY are set.
// - anything else, or Montonio without keys: no provider (paid checkouts say payments are not available; free ones still work).
// References are MONTONIO_REFERENCE_PREFIX (default "SG-") + a number; a prefix that is no prefix turns payments off.

const noted = new Set<string>();
function off(why: string): null {
  if (!noted.has(why)) {
    noted.add(why);
    logNote(`[payments] ${why}: online payments are off`);
  }
  return null;
}

type ProviderEnv = Pick<ServerEnv, "SITE_URL" | "production" | "PAYMENT_PROVIDER" | "SITE_GATE" | "MONTONIO_ACCESS_KEY" | "MONTONIO_SECRET_KEY" | "MONTONIO_ENV" | "MONTONIO_REFERENCE_PREFIX">;

/** This environment's order reference prefix (MONTONIO_REFERENCE_PREFIX, default "SG-"); null when it is set to something that is no prefix. */
export function referencePrefix(env: Pick<ServerEnv, "MONTONIO_REFERENCE_PREFIX"> = serverEnv()): string | null {
  const prefix = env.MONTONIO_REFERENCE_PREFIX ?? DEFAULT_REFERENCE_PREFIX;
  return isReferencePrefix(prefix) ? prefix : null;
}

export function paymentProvider(env: ProviderEnv = serverEnv()): PaymentProvider | null {
  const prefix = referencePrefix(env);
  if (!prefix) return off("MONTONIO_REFERENCE_PREFIX must be 2 to 16 capitals, digits or hyphens, not ending in a digit");
  const name = env.PAYMENT_PROVIDER;
  if (name === "mock") {
    if (env.production && !env.SITE_GATE) return off("PAYMENT_PROVIDER=mock is refused on a production site without SITE_GATE");
    return mockProvider({ referencePrefix: prefix });
  }
  if (name !== undefined && name !== "montonio") return off("PAYMENT_PROVIDER is neither montonio nor mock");
  const config = montonioConfig(env);
  if (!config) return null;
  return montonioProvider({ client: montonioClient(config), referencePrefix: prefix, siteUrl: env.SITE_URL });
}

/** The ways of paying a checkout page offers now; none while payments are off. */
export const paymentMethods = async (provider: PaymentProvider | null = paymentProvider()): Promise<readonly PaymentMethod[]> => (provider ? provider.methods() : []);
