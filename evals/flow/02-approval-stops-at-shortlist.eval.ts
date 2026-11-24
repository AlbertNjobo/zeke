import { defineEval } from "eve/evals";
import { resetEvalState, withProposedTape } from "../helpers/state";

export default defineEval({
  description: "An approved restock builds a shortlist but still stops before RFQs.",
  tags: ["flow", "slow"],
  async test(t) {
    await resetEvalState(withProposedTape);
    await t.send("[App] The buyer approved the tape restock. Build the shortlist.");
    t.succeeded();
    t.calledTool("check_stock");
    t.calledTool("search_known_suppliers");
    t.calledTool("propose_shortlist");
    t.notCalledTool("send_rfqs");
  },
});
