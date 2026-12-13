import { defineAgent } from "eve";
import { ZEKE_CHAT_MODEL } from "./lib/zeke/models";

export default defineAgent({
  model: ZEKE_CHAT_MODEL,
  modelContextWindowTokens: 1_000_000,
  reasoning: "low",
});
