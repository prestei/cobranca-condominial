import type { Metadata, Viewport } from "next";
import Script from "next/script";
import type { ReactNode } from "react";
import { Providers } from "@/app/providers";
import { PWA_HEAD_INSTALL_SCRIPT } from "@/lib/pwa/head-install-snippet";
import { openSans } from "@/lib/fonts/open-sans";
import { PWA_DISPLAY_NAME, PWA_SHORT_NAME } from "@/lib/pwa/branding";
import "./globals.css";

export const metadata: Metadata = {
  title: PWA_DISPLAY_NAME,
  description: PWA_DISPLAY_NAME,
  applicationName: PWA_DISPLAY_NAME,
  appleWebApp: {
    capable: true,
    title: PWA_SHORT_NAME,
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    apple: "/pwa/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#1B2A41",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" className={openSans.variable} suppressHydrationWarning>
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
