import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  experimental: {
    // One 404 page for URLs no route matches (the app has several root layouts: site, admin, gate).
    globalNotFound: true,
  },
  async rewrites() {
    // Browsers ask for /favicon.ico on their own; serve the PNG icon (the proxy does not touch this path).
    return [
      { source: "/favicon.ico", destination: "/icons/favicon-48.png" },
      // The design review pages are static files in public/design (built by design-options/src/build.py --app).
      { source: "/design", destination: "/design/index.html" },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // The service worker must never be cached by the browser's HTTP cache, or an update would wait for days.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache, no-store, must-revalidate" }] },
      // The letters' fonts are asked for by mail programs, from no site at all.
      { source: "/mail/fonts/:path*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      // Signed-in pages and admin are private.
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // The design review overview shows each option in a frame of its own: same-site frames only, never indexed.
      // Comes after the line for every path, so it overrides X-Frame-Options there.
      {
        source: "/design/:path*",
        headers: [
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
        ],
      },
      { source: "/design", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
    ];
  },
};

export default nextConfig;
