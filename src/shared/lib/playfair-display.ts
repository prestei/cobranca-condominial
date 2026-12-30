import localFont from "next/font/local";

export const playfairDisplay = localFont({
  src: [
    {
      path: "../../styles/fonts/playfair-display/playfair-display-latin-700-italic.woff2",
      weight: "700",
      style: "italic",
    },
  ],
  variable: "--font-playfair-display",
  display: "swap",
});