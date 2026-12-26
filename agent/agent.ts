import { defineAgent } from "eve";
import { ZEKE_CHAT_CONTEXT, ZEKE_CHAT_MODEL } from "./lib/zeke/models";

export default defineAgent({
  model: ZEKE_CHAT_MODEL,
  modelContextWindowTokens: ZEKE_CHAT_CONTEXT,
  reasoning: "low",
});
