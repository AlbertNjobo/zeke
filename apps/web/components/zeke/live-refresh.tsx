"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useTransition } from "react";

/**
 * Polls the state's version every few seconds while the tab is visible and re-reads the page's
 * server data only when it changed, so what Zeke does in the background (filing a quote, drafting
 * a PO) appears without a reload. Client state, like an open panel, stays.
 */
export function LiveRefresh({ everyMs = 4000 }: { everyMs?: number }) {
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const refreshingRef = useRef(refreshing);
  useEffect(() => {
    refreshingRef.current = refreshing;
  }, [refreshing]);

  useEffect(() => {
    let lastSeen: string | undefined;
    let inFlight = false;
    let cancelled = false;

    const poll = async () => {
      if (document.visibilityState !== "visible" || inFlight || refreshingRef.current) return;
      inFlight = true;
      try {
        const res = await fetch("/api/version", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const { version } = (await res.json()) as { version?: string };
        if (version === undefined || cancelled) return;
        // The first answer is the baseline: the page was just rendered from this state.
        const changed = lastSeen !== undefined && version !== lastSeen;
        lastSeen = version;
        if (changed) startTransition(() => router.refresh());
      } catch {
        // Offline or mid-deploy: try again on the next tick.
      } finally {
        inFlight = false;
      }
    };

    const onVisible = () => {
      if (document.visibilityState === "visible") void poll();
    };

    void poll();
    const id = window.setInterval(poll, everyMs);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [router, everyMs]);

  return null;
}
