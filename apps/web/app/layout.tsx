import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { DirectionProvider } from "@/components/foundations/direction/direction";
import { ThemeColor } from "@/components/zeke/theme-color";
import { ZekePanelProvider } from "@/components/zeke/zeke-panel";
import { cx } from "@/utils/cx";
import "./globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Zeke", template: "%s · Zeke" },
  description: "Zeke watches your stock, asks before it buys, and chases suppliers by email, WhatsApp and phone.",
};

const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("boardui:theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`;

export default function RootLayout({ children }: { readonly children: ReactNode }) {
  return (
    <html className={cx(sans.variable, mono.variable)} lang="en-US" dir="ltr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:start-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-background-primary-default focus:px-4 focus:py-2 focus:text-body-2-medium focus:text-text-primary focus:shadow-md focus:ring-2 focus:ring-border-focus-ring"
        >
          Skip to main content
        </a>
        <ThemeColor />
        <DirectionProvider locale="en-US">
          <ZekePanelProvider>{children}</ZekePanelProvider>
        </DirectionProvider>
      </body>
    </html>
  );
}
