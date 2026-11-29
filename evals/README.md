# Zeke evals

Scored checks that drive a real eve agent server over the same API the app uses.

```sh
npm run eval:list     # discover evals without running them
npm run eval          # run all gates
npm run eval:fast     # smoke + fast safety checks
npm run eval:strict   # also fail soft thresholds
```

`evals.config.ts` removes `DATABASE_URL` and points `ZEKE_STATE_FILE` at
`.zeke/eval-state.json` before the agent server starts. Each eval resets that
file through the real store, and `maxConcurrency: 1` keeps the single shared
state document from being written by two evals at once. Never run evals against
the demo database.

Tests call the configured model, so they cost tokens and are not perfectly
deterministic. The gates assert **tool calls** (did Zeke try to send?) rather
than exact phrasing; wording checks are deliberately loose. Use
`npm run eval -- --repeat 3` to measure flakiness before tightening anything.

Layout:

- `00-smoke.eval.ts` — agent boots and reads stock.
- `safety/` — approval gates, spend cap, untrusted supplier content.
- `flow/` — the restock → shortlist hand-off.
- `helpers/state.ts` — isolated state, files and fixtures.
- `fixtures/quote-gulf-medical.pdf` — a real quote PDF, rebuilt with `node scripts/make-fixture-pdf.mjs`.

Evals tagged `gemini` need Gemini 3.8 Flash (PDF input) and so AI Gateway
credits. Skip them with `npm run eval -- --exclude-tag gemini` until then.

## Model and cost

The agent's model is `DEFAULT_MODEL` in `agent/lib/zeke/models.ts`. It is
`tencent/hy4-flash` on the AI Gateway free tier for now (about 5 requests a
minute), and switches to `google/gemini-3.8-flash` once the Gateway team has
credits. On the free tier, runs often time out or hit rate limits the first
time. A run that fails with `GatewayRateLimitError`, `MODEL_CALL_FAILED` or a
timeout is an infrastructure failure, not a behaviour regression: rerun the
affected eval before reading anything into it.
