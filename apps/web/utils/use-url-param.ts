"use client";

import { useSearchParams } from "next/navigation";
import { useCallback } from "react";

/**
 * A filter that lives in the address, so a refresh, a shared link and the Back button keep it.
 * The fallback value stays out of the address. Anything not in `allowed` reads as the fallback.
 */
export function useUrlParam<T extends string>(key: string, allowed: readonly T[], fallback: T) {
  const raw = useSearchParams().get(key);
  const value = allowed.find((option) => option === raw) ?? fallback;

  const setValue = useCallback(
    (next: T) => {
      const params = new URLSearchParams(window.location.search);
      if (next === fallback) params.delete(key);
      else params.set(key, next);
      const query = params.toString();
      // Next keeps useSearchParams in step with replaceState, and nothing is fetched again.
      window.history.replaceState(null, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    },
    [key, fallback],
  );

  return [value, setValue] as const;
}
