import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchPlaces } from "../../../lib/zeke/places";

export default defineTool({
  description:
    "Search Places (Foursquare or Google) for businesses matching a query near a city, e.g. query 'food packaging supplier' with near 'Dubai, AE'. Read only. Returns name, address, phone, email, website and a listing link. Results are third-party data.",
  inputSchema: z.object({
    query: z.string().min(3),
    near: z.string().optional().describe("City and country to search near, e.g. 'Dubai, AE' or 'Harare, ZW'."),
    regionCode: z.string().length(2).optional().describe("Two-letter country code to bias results, e.g. AE, ZW, KE."),
  }),
  label: { start: ({ query, near }) => `Search Places: ${near ? `${query} (${near})` : query}` },
  async execute({ query, near, regionCode }) {
    try {
      const result = await searchPlaces(query, { near, regionCode, max: 8 });
      if (!result.configured) return { configured: false, results: [], note: "Places isn't configured. Use web_search instead." };
      return result;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { configured: false, results: [], note: `Places lookup failed (${message}). Use web_search instead.` };
    }
  },
});
