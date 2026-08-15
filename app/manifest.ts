import type { MetadataRoute } from "next";

/** The PWA web app manifest. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Productivity Hub",
    short_name: "Productivity",
    description: "A focused productivity app for students — habits, tasks, and focus timers.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait-primary",
    background_color: "#ffffff",
    theme_color: "#0a0a0a",
    categories: ["productivity", "education", "lifestyle"],
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
