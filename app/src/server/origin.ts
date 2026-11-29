import { serverEnv } from "./env";

/**
 * Was this state-changing request sent by our own pages? Browsers send Origin on every cross-site POST (and on same-site ones
 * from fetch and forms), so a missing or foreign Origin is refused. This blocks login CSRF and forms posted from other sites,
 * including text/plain bodies crafted to look like JSON.
 */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const own = new URL(request.url).origin;
  if (origin === own) return true;
  try {
    return origin === new URL(serverEnv().SITE_URL).origin;
  } catch {
    return false;
  }
}
