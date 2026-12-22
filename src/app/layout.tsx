import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { Providers } from "@/app/providers";
import { PWA_HEAD_INSTALL_SCRIPT } from "@/shared/lib/pwa/head-install-snippet";
import { openSans } from "@/lib/fonts/open-sans";
import {
  PWA_APPLE_ICON_PATH,
  PWA_DISPLAY_NAME,
  PWA_FAVICON_PATH,
  PWA_ICON_192_PATH,
  PWA_ICON_512_PATH,
  PWA_MANIFEST_PATH,
  PWA_SHORT_NAME,
} from "@/shared/lib/pwa/branding";
import "@/styles/globals.css";

export const metadata: Metadata = {
  title: PWA_DISPLAY_NAME,
  description: PWA_DISPLAY_NAME,
  applicationName: PWA_DISPLAY_NAME,
  manifest: PWA_MANIFEST_PATH,
  appleWebApp: {
    capable: true,
    title: PWA_SHORT_NAME,
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: PWA_FAVICON_PATH, type: "image/png" },
      { url: PWA_ICON_192_PATH, sizes: "192x192", type: "image/png" },
      { url: PWA_ICON_512_PATH, sizes: "512x512", type: "image/png" },
    ],
    apple: PWA_APPLE_ICON_PATH,
    shortcut: PWA_FAVICON_PATH,
  },
};

export const viewport: Viewport = {
  themeColor: "#1B2A41",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="pt-BR"
      className={openSans.variable}
      data-app-env={process.env.NODE_ENV}
      suppressHydrationWarning
    >
      <body
        className="bg-background font-sans text-on-background"
        suppressHydrationWarning
      >
        <Script id="pwa-head-install" strategy="beforeInteractive">
          {PWA_HEAD_INSTALL_SCRIPT}
        </Script>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
