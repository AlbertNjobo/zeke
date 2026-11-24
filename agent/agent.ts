import { defineAgent } from "eve";
import { DEFAULT_MODEL } from "./lib/zeke/models";

export default defineAgent({
  model: DEFAULT_MODEL,
  reasoning: "high",
});
