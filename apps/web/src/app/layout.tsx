import type { Metadata } from "next";
import { Source_Serif_4 } from "next/font/google";
import type { ReactNode } from "react";
import { TRPCProvider } from "@/lib/trpc/provider";
import { ThemeBootstrap } from "@/components/theme/theme-bootstrap";
import "./globals.css";

const sourceSerif = Source_Serif_4({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "600"],
  variable: "--font-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: "KuberTube",
  description:
    "Учебный workspace для целенаправленного изучения тем без отвлечений.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ru" className={sourceSerif.variable} suppressHydrationWarning>
      <head>
        <ThemeBootstrap />
      </head>
      <body>
        {/* Skip-link — invisible until focused. Keyboard users land on
            it first, can jump straight past navigation. Targets pages
            that mark their content with id="main"; falls back to
            scrolling to top otherwise. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:inline-flex focus:h-9 focus:items-center focus:rounded-md focus:bg-foreground focus:px-3 focus:text-sm focus:font-medium focus:text-background"
        >
          Skip to content
        </a>
        <TRPCProvider>{children}</TRPCProvider>
      </body>
    </html>
  );
}
