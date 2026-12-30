"use client";

import type { ReactNode } from "react";
import { useEffect } from "react";

/** Tela cheia sem rolagem — o conteúdo cabe na viewport. */
export default function LoginLayout({ children }: { children: ReactNode }) {
  useEffect(() => {
    const { documentElement: html, body } = document;
    const prevHtmlOverflow = html.style.overflow;
    const prevBodyOverflow = body.style.overflow;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    return () => {
      html.style.overflow = prevHtmlOverflow;
      body.style.overflow = prevBodyOverflow;
    };
  }, []);

  return children;
}