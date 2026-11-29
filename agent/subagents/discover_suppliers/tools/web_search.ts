import { webSearch } from "eve/tools/web_search";

// Gemini's Google Search grounding when the model supports it; Parallel otherwise.
export default webSearch({ provider: "native", fallback: "parallel" });
