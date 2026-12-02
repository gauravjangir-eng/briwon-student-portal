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
  // Uploads go through server actions (default limit 1 MB). Files are capped at 10 MB each
  // and the admission form takes up to four, so allow 45 MB per request.
  // The middleware buffers request bodies too (default 10 MB), so raise that to match.
  experimental: { serverActions: { bodySizeLimit: "45mb" }, middlewareClientMaxBodySize: "45mb" },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
