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
- `helpers/state.ts` — isolated state and fixtures.

## Model rate limits

These evals call the real configured model. `tencent/hy4-flash` is currently
limited to 5 requests per minute on the Vercel AI Gateway team, so running all
seven back to back can hit `GatewayRateLimitError` and fail turns with
`MODEL_CALL_FAILED`. Run in small batches with a minute between them, or use
`npm run eval:fast`. A rate-limited run is an infrastructure failure, not a
behavior regression — rerun the affected eval after the window resets.
