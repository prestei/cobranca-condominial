import type { MetadataRoute } from "next";
import { PWA_DISPLAY_NAME, PWA_SHORT_NAME } from "@/lib/pwa/branding";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: PWA_DISPLAY_NAME,
    short_name: PWA_SHORT_NAME,
    description: PWA_DISPLAY_NAME,
    start_url: "/",
    scope: "/",
    display: "standalone",
    prefer_related_applications: false,
    background_color: "#F6F8FB",
    theme_color: "#1B2A41",
    lang: "pt-BR",
    orientation: "any",
    icons: [
      {
        src: "/pwa/icon-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/pwa/icon-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}