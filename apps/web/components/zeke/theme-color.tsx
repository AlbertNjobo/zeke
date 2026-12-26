"use client";

import { useEffect } from "react";

/** Keeps the phone browser's bar the same colour as the page, in light and dark. */
export function ThemeColor() {
  useEffect(() => {
    const meta = document.createElement("meta");
    meta.name = "theme-color";
    document.head.append(meta);
    const apply = () => {
      meta.content = getComputedStyle(document.body).backgroundColor;
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
    return () => {
      observer.disconnect();
      meta.remove();
    };
  }, []);
  return null;
}
