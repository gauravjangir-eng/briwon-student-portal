import type { MetadataRoute } from "next";

/**
 * Lets students and staff add the portal to their phone's home screen like an app
 * (Android: "Install app"; iPhone: Share → Add to Home Screen). Opens full screen on the dashboard.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Briwon Academy Portal",
    short_name: "Briwon",
    description: "Attendance, classes, assignments, fees and certificates at Briwon Academy.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#244879",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
