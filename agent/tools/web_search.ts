import { webSearch } from "eve/tools/web_search";

// Gemini's own Google Search grounding, with Parallel if the request lands on another model.
export default webSearch({ provider: "native", fallback: "parallel" });
