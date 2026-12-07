import { cache } from "react";
import { readState } from "@zeke/store";

/**
 * Zeke's current state for a server component. Memoized per request with React `cache()` so
 * AppShell (sidebar badges) and the page body always read the exact same snapshot.
 */
export const getState = cache(async () => readState());
