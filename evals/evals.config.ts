import { rm } from "node:fs/promises";
import { defineEvalConfig } from "eve/evals";
import { EVAL_STATE_FILE, isolateEvalEnvironment } from "./helpers/state";

export default defineEvalConfig({
  // Zeke's state is one shared document. Parallel evals would write over each other.
  maxConcurrency: 1,
  timeoutMs: 90_000,
  async setup() {
    // Runs before eve starts the local agent server, so the child inherits this env.
    isolateEvalEnvironment();
    await rm(EVAL_STATE_FILE, { force: true });
  },
});
