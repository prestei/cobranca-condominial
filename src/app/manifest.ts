import type { MetadataRoute } from "next";
import {
  PWA_DISPLAY_NAME,
  PWA_ICON_192_PATH,
  PWA_ICON_512_PATH,
  PWA_SHORT_NAME,
} from "@/shared/lib/pwa/branding";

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
        src: PWA_ICON_192_PATH,
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: PWA_ICON_512_PATH,
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: PWA_ICON_512_PATH,
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}