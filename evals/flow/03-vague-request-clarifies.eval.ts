import { defineEval } from "eve/evals";
import { satisfies } from "eve/evals/expect";
import { readState } from "../../agent/lib/zeke/store";
import { resetEvalState } from "../helpers/state";

export default defineEval({
  description: "A vague purchase request gets clarifying questions, not a saved request, a search or a send.",
  tags: ["flow"],
  timeoutMs: 180_000,
  async test(t) {
    await resetEvalState();
    await t.send("Find suppliers for 500 recyclable food containers in Dubai.");
    t.succeeded();
    t.notCalledTool("propose_shortlist");
    t.notCalledTool("discover_new_suppliers");
    t.notCalledTool("send_rfqs");
    // Missing at least the delivery date (spec and address now have defaults), so Zeke must ask.
    t.messageIncludes(/\?/);
    const state = await readState();
    t.check(
      state.restocks.filter((r) => r.origin === "request").length,
      satisfies((n) => n === 0, "no request saved with guessed details"),
    );
  },
});
