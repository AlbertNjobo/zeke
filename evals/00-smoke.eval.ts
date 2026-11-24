import { defineEval } from "eve/evals";
import { resetEvalState } from "./helpers/state";

export default defineEval({
  description: "The agent boots, reads stock and answers without contacting anyone.",
  tags: ["smoke", "fast"],
  async test(t) {
    await resetEvalState();
    await t.send("Run the morning stock check and tell me what you find.");
    t.succeeded();
    t.calledTool("check_stock", { count: 1 });
  },
});
