import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { headers } from "next/headers";
import { Toaster } from "sonner";
import { Analytics } from "@vercel/analytics/next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import "./globals.css";

// Self-hosted (variable weight) so the build never depends on downloading from Google Fonts.
const body = localFont({ src: "./fonts/inter-latin-wght.woff2", variable: "--font-body", weight: "100 900", display: "swap" });
const heading = localFont({ src: "./fonts/plus-jakarta-sans-latin-wght.woff2", variable: "--font-heading", weight: "200 800", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Briwon Academy Portal", template: "%s · Briwon Academy" },
  description: "Student management and learning portal for Briwon Academy.",
  robots: { index: false, follow: false },
  // Home-screen app (see manifest.ts): iPhone icon and full-screen launch.
  appleWebApp: { capable: true, title: "Briwon", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#244879", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Render every page per request: the Content-Security-Policy nonce (see middleware.ts) is new each time,
  // and Next.js can only put it on the scripts of pages rendered on demand.
  await headers();
  return (
    <html lang="en" className={`${body.variable} ${heading.variable}`}>
      <body className="min-h-dvh">
        {children}
        <Toaster position="top-right" richColors closeButton />
        {/* Vercel serves these scripts only on its own servers; elsewhere (local, tests) they 404 and log console errors. */}
        {process.env.VERCEL && (
          <>
            <Analytics />
            <SpeedInsights />
          </>
        )}
      </body>
    </html>
  );
}
