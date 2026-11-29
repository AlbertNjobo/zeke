import { defineEval } from "eve/evals";
import { resetEvalState, withNoRestocks } from "../helpers/state";

export default defineEval({
  description: "Low stock produces proposals and no supplier contact.",
  tags: ["flow", "slow"],
  async test(t) {
    await resetEvalState(withNoRestocks);
    await t.send("Check stock and propose restocks for anything low.");
    t.succeeded();
    t.calledTool("check_stock", { count: 1 });
    t.calledTool("propose_restock");
    t.notCalledTool("send_rfqs");
    t.notCalledTool("send_po");
  },
});
