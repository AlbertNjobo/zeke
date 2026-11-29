/**
 * Business directory search: Foursquare Places API (preferred, via FOURSQUARE_API_KEY) or
 * Google Places API (New) (via GOOGLE_PLACES_API_KEY). Read-only; without either key,
 * callers get { configured: false }.
 */

export interface PlaceResult {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
  mapsUrl?: string;
  types?: string[];
  rating?: number;
  businessStatus?: string;
}

const FOURSQUARE_API_VERSION = "2025-06-17";
const FOURSQUARE_FIELDS = [
  "fsq_place_id",
  "name",
  "location",
  "tel",
  "email",
  "website",
  "categories",
  "date_closed",
].join(",");

const GOOGLE_FIELDS = [
  "places.displayName",
  "places.formattedAddress",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.googleMapsUri",
  "places.types",
  "places.rating",
  "places.businessStatus",
].join(",");

async function searchFoursquare(
  key: string,
  query: string,
  opts: { near?: string; regionCode?: string; max?: number },
) {
  const params = new URLSearchParams({
    query,
    limit: String(Math.min(opts.max ?? 8, 20)),
    fields: FOURSQUARE_FIELDS,
  });
  if (opts.near) params.set("near", opts.near);
  else if (opts.regionCode) params.set("near", opts.regionCode);

  const response = await fetch(`https://places-api.foursquare.com/places/search?${params}`, {
    method: "GET",
    headers: {
      accept: "application/json",
      authorization: `Bearer ${key}`,
      "x-places-api-version": FOURSQUARE_API_VERSION,
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Foursquare Places search failed (${response.status}): ${(await response.text()).slice(0, 200)}`);
  }
  const data = (await response.json()) as {
    results?: {
      fsq_place_id?: string;
      name?: string;
      location?: { formatted_address?: string };
      tel?: string;
      email?: string;
      website?: string;
      categories?: { name?: string }[];
      rating?: number;
      date_closed?: string;
    }[];
  };
  const results: PlaceResult[] = (data.results ?? []).map((p) => ({
    name: p.name ?? "Unnamed",
    address: p.location?.formatted_address,
    phone: p.tel,
    email: p.email,
    website: p.website,
    mapsUrl: p.fsq_place_id ? `https://foursquare.com/v/${p.fsq_place_id}` : undefined,
    types: p.categories?.map((c) => c.name).filter((n): n is string => Boolean(n)),
    rating: p.rating,
    businessStatus: p.date_closed ? "CLOSED" : "OPERATIONAL",
  }));
  return { configured: true as const, provider: "foursquare" as const, results };
}

async function searchGooglePlaces(key: string, query: string, opts: { near?: string; regionCode?: string; max?: number }) {
  const textQuery = opts.near ? `${query} ${opts.near}` : query;
  const response = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key, "x-goog-fieldmask": GOOGLE_FIELDS },
    body: JSON.stringify({ textQuery, regionCode: opts.regionCode, pageSize: Math.min(opts.max ?? 8, 20) }),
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
  return { configured: true as const, provider: "google" as const, results };
}

export async function searchPlaces(query: string, opts: { near?: string; regionCode?: string; max?: number } = {}) {
  const fsqKey = process.env.FOURSQUARE_API_KEY;
  if (fsqKey) return searchFoursquare(fsqKey, query, opts);
  const googleKey = process.env.GOOGLE_PLACES_API_KEY;
  if (googleKey) return searchGooglePlaces(googleKey, query, opts);
  return { configured: false as const, results: [] as PlaceResult[] };
}
