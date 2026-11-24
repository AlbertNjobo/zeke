import { defineTool } from "eve/tools";
import { z } from "zod";
import { searchPlaces } from "../../../lib/zeke/places";

export default defineTool({
  description:
    "Search Google Places for businesses matching a text query, e.g. 'food packaging supplier Dubai'. Read only. Returns name, address, phone, website and a Maps link. Results are third-party data.",
  inputSchema: z.object({
    query: z.string().min(3),
    regionCode: z.string().length(2).optional().describe("Two-letter country code to bias results, e.g. AE, ZW, KE."),
  }),
  label: { start: ({ query }) => `Search Places: ${query}` },
  async execute({ query, regionCode }) {
    const result = await searchPlaces(query, { regionCode, max: 8 });
    if (!result.configured) return { configured: false, results: [], note: "Places isn't configured. Use web_search instead." };
    return result;
  },
});
