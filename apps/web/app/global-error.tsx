"use client";

import { RiArrowLeftLine, RiRefreshLine } from "@remixicon/react";
import { Geist } from "next/font/google";
import { useEffect } from "react";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { ZekeFace } from "@/components/zeke/zeke-face";
import "./globals.css";

const sans = Geist({ variable: "--font-geist", subsets: ["latin"], display: "swap" });

// global-error replaces the root layout, so it applies the saved theme itself.
const THEME_INIT_SCRIPT = `(function(){try{if(localStorage.getItem("boardui:theme")==="dark"){document.documentElement.classList.add("dark")}}catch(e){}})();`;

/** The root layout itself failed. Renders its own document. */
export default function GlobalError({
  error,
  reset,
  retry,
}: {
  error: unknown;
  reset: () => void;
  retry?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html className={sans.variable} lang="en-US" dir="ltr" suppressHydrationWarning>
      <head>
        <title>Something went wrong · Zeke</title>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans">
        <main className="flex min-h-dvh items-center justify-center bg-background-full px-5 py-16 text-text-primary md:px-8">
          <div className="flex max-w-96 flex-col items-center gap-4 text-center">
            <ZekeFace state="alert" size={72} decorative />
            <div className="flex flex-col gap-1.5">
              <h1 className="text-title-2-semibold tracking-tight text-text-primary">Something went wrong</h1>
              <p className="text-body-regular text-text-secondary">Zeke couldn&apos;t load the app. Nothing was sent to a supplier.</p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Button leadingIcon={RiRefreshLine} onClick={() => (retry ?? reset)()}>
                Try again
              </Button>
              <ButtonLink href="/" variant="secondary" leadingIcon={RiArrowLeftLine}>
                Back to Overview
              </ButtonLink>
            </div>
          </div>
        </main>
      </body>
    </html>
  );
}
