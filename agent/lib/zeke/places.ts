/**
 * Google Places API (New) Text Search: an official, read-only way to find businesses near a city.
 * Configured with GOOGLE_PLACES_API_KEY; without it, callers get { configured: false }.
 */

export interface PlaceResult {
  name: string;
  address?: string;
  phone?: string;
  website?: string;
  mapsUrl?: string;
  types?: string[];
  rating?: number;
  businessStatus?: string;
}

const FIELDS = [
  "places.displayName",
  "places.formattedAddress",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.types",
  "places.rating",
  "places.businessStatus",
].join(",");

export async function searchPlaces(query: string, opts: { regionCode?: string; max?: number } = {}) {
  const key = process.env.GOOGLE_PLACES_API_KEY;
  if (!key) return { configured: false as const, results: [] as PlaceResult[] };
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": FIELDS },
    body: JSON.stringify({ textQuery: query, regionCode: opts.regionCode, pageSize: Math.min(opts.max ?? 8, 20) }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`Places search failed (${response.status}): ${(await response.text()).slice(0, 200)}`);
  const data = (await response.json()) as {
    places?: {
      displayName?: { text?: string };
      formattedAddress?: string;
      internationalPhoneNumber?: string;
      websiteUri?: string;
      googleMapsUri?: string;
      types?: string[];
      rating?: number;
      businessStatus?: string;
    }[];
  };
  const results: PlaceResult[] = (data.places ?? []).map((p) => ({
    name: p.displayName?.text ?? "Unnamed",
    address: p.formattedAddress,
    phone: p.internationalPhoneNumber,
    website: p.websiteUri,
    mapsUrl: p.googleMapsUri,
    types: p.types,
    rating: p.rating,
    businessStatus: p.businessStatus,
  }));
  return { configured: true as const, results };
}
