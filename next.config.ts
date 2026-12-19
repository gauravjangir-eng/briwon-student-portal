import type { NextConfig } from "next";

const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Geolocation (GPS check-in) and the microphone (Briwon AI voice input) are allowed on our own pages only.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(self)" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Put the page title, description and "noindex" tag in <head> for every visitor. By default Next.js
  // streams them into <body> for normal browsers, where search engines and Lighthouse can miss them.
  htmlLimitedBots: /.*/,
  // Uploads go through server actions (default limit 1 MB). Files are capped at 10 MB each
  // and the admission form takes up to four, so allow 45 MB per request.
  // The middleware buffers request bodies too (default 10 MB), so raise that to match.
  experimental: {
    serverActions: { bodySizeLimit: "45mb" },
    middlewareClientMaxBodySize: "45mb",
    // Keep pages the admin just visited in the browser for 30 seconds, so going back and forth
    // between sidebar pages is instant instead of reloading every time. Every save refreshes the
    // page (router.refresh), which clears this cache, so data never looks out of date after a change.
    staleTimes: { dynamic: 30 },
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Logos rarely change: phones and laptops keep them for a day (and use the old copy for a week
      // while checking for a new one) instead of asking the server again on every page.
      { source: "/brand/:file*", headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }] },
    ];
  },
};

export default nextConfig;
