import { defineTool } from "eve/tools";
import { z } from "zod";
import { areaOf, logDiscovery } from "../../../lib/zeke/discovery-log";
import { httpsUrl } from "../../../lib/zeke/firecrawl";
import { searchPlaces } from "../../../lib/zeke/places";

export default defineTool({
  description:
    "Search Places (Foursquare or Google) for businesses matching a query near a city, e.g. query 'food packaging supplier' with near 'Dubai, AE'. Read only. Returns name, address, phone, email, website and a listing link. Results are third-party data.",
  inputSchema: z.object({
    query: z.string().min(3),
    near: z.string().optional().describe("City and country to search near, e.g. 'Dubai, AE' or 'Harare, ZW'."),
    regionCode: z.string().length(2).optional().describe("Two-letter country code to bias results, e.g. AE, ZW, KE."),
    restockId: z.string().optional().describe("The purchase id from your brief, so the buyer can watch the search."),
  }),
  label: { start: ({ query, near }) => `Search Places: ${near ? `${query} (${near})` : query}` },
  async execute({ query, near, regionCode, restockId }) {
    try {
      const result = await searchPlaces(query, { near, regionCode, max: 8 });
      if (!result.configured) return { configured: false, results: [], note: "Places isn't configured. Use web_search instead." };
      const open = result.results.filter((p) => p.businessStatus !== "CLOSED" && p.businessStatus !== "CLOSED_PERMANENTLY");
      await logDiscovery(restockId, [
        { kind: "search", source: "places", text: near ? `${query} near ${near}` : query, count: open.length },
        ...open.slice(0, 5).map((p) => ({
          kind: "found" as const,
          source: "places" as const,
          text: p.name,
          area: areaOf(p.address),
          rating: typeof p.rating === "number" ? p.rating : undefined,
          website: httpsUrl(p.website),
          mapsUrl: httpsUrl(p.mapsUrl),
        })),
      ]);
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { configured: false, results: [], note: `Places lookup failed (${message}). Use web_search instead.` };
    }
  },
});
