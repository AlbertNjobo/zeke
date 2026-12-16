import { nowIso, restockById } from "./logic";
import { updateState } from "./store";
import type { DiscoveryEvent, Supplier, ZekeState } from "./types";

/** Enough to watch a search unfold without the record growing without end. */
const MAX_EVENTS = 40;

/**
 * Add steps to a purchase's supplier-search log, so the buyer watches it live. Best effort: a
 * failed write never breaks the research itself, and a purchase without a search is left alone.
 */
export async function logDiscovery(restockId: string | undefined, events: Omit<DiscoveryEvent, "at">[]) {
  if (!restockId || events.length === 0) return;
  try {
    await updateState((state) => appendDiscovery(state, restockId, events));
  } catch {
    // The log is a window onto the work, not the work.
  }
}

export function appendDiscovery(state: ZekeState, restockId: string, events: Omit<DiscoveryEvent, "at">[]) {
  const r = restockById(state, restockId);
  if (!r?.discovery) return;
  const at = nowIso();
  const log = [...(r.discovery.log ?? []), ...events.map((e) => ({ ...e, at }))];
  r.discovery.log = log.slice(-MAX_EVENTS);
}

/** A street address cut down to the part a buyer recognises: "Al Quoz Industrial 3, Dubai". */
export function areaOf(address?: string) {
  if (!address) return undefined;
  const parts = address.split(",").map((p) => p.trim()).filter(Boolean);
  const useful = parts.length > 3 ? parts.slice(-3, -1) : parts.length > 1 ? parts.slice(-2) : parts;
  const area = useful.join(", ");
  return area.length > 60 ? `${area.slice(0, 59)}…` : area || undefined;
}

function norm(text?: string) {
  return (text ?? "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function hostOf(url?: string) {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : undefined;
  } catch {
    return undefined;
  }
}

/**
 * What the search itself saw about a business (picture, area, rating, website), matched by name or
 * site. Taken only from logged results, never from what the model wrote about the supplier.
 */
export function discoveredDetails(state: ZekeState, restockId: string, name: string, urls: (string | undefined)[]) {
  const log = restockById(state, restockId)?.discovery?.log ?? [];
  const wanted = norm(name);
  const hosts = new Set(urls.map(hostOf).filter(Boolean));
  const matches = log.filter((e) => e.kind !== "search" && (norm(e.text) === wanted || (e.website && hosts.has(hostOf(e.website)))));
  const pick = <K extends keyof DiscoveryEvent>(k: K) => [...matches].reverse().find((e) => e[k] !== undefined)?.[k];
  const details: Pick<Supplier, "imageUrl" | "area" | "rating" | "website"> = {
    imageUrl: pick("imageUrl") as string | undefined,
    area: pick("area") as string | undefined,
    rating: pick("rating") as number | undefined,
    website: pick("website") as string | undefined,
  };
  return details;
}
