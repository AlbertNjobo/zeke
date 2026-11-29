import { defineAgent } from "eve";
import { DEFAULT_MODEL } from "../../lib/zeke/models";

export default defineAgent({
  description:
    "Find candidate suppliers the buyer hasn't used, with official web search and Google Places, and vet each for location, category fit and obvious gaps. Send it the item, spec, quantity, delivery city and must-haves. It returns candidates as JSON with public source URLs. It only reads; it never contacts or records a supplier.",
  model: DEFAULT_MODEL,
  reasoning: "medium",
});
