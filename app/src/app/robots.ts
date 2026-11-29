import type { MetadataRoute } from "next";
import { serverEnv } from "@/server/env";

// Until launch (SITE_INDEX unset) nothing may be crawled. /admin and /api are never crawled.

export const dynamic = "force-dynamic";

const ALWAYS_DISALLOWED = ["/admin", "/api"];

export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_INDEX !== "1") {
    return { rules: { userAgent: "*", disallow: ["/", ...ALWAYS_DISALLOWED] } };
  }
  return {
    rules: { userAgent: "*", allow: "/", disallow: ALWAYS_DISALLOWED },
    sitemap: `${serverEnv().SITE_URL}/sitemap.xml`,
  };
}
