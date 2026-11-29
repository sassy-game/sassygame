import { safeEqual } from "@/server/token";

/**
 * Is this request the scheduler? Vercel Cron sends "Authorization: Bearer <CRON_SECRET>". Without a configured secret
 * nobody is: the cron routes then always answer 401.
 */
export function isCronRequest(authorization: string | null | undefined, secret: string | undefined): boolean {
  if (!secret) return false;
  return safeEqual(authorization ?? "", `Bearer ${secret}`);
}
