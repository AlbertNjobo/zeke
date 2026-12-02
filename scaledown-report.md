# ScaleDown Migration Plan — zeke

> Generated: 2026-12-02T09:34:14.966Z
> Report version: 1

## Current AI Architecture

Zeke is a procurement agent built on the eve framework (which wraps the Vercel AI SDK). There are no direct OpenAI/Anthropic SDK calls in app code: every model call is made by eve from an agent definition. The root agent (agent/agent.ts) is a multi-step tool-calling agent with ~20 tools that also writes the buyer-facing replies; it runs on the free Vercel AI Gateway model tencent/hy4-flash. Two subagents hang off it: discover_suppliers (web/places search loop that returns vetted supplier JSON, same free model) and parse_quote (reads one supplier quote PDF/image/CSV/XLSX and returns structured JSON, on gemini-3.5-flash-lite). The web app also runs a realtime voice front end (openai/gpt-live-1 over AI Gateway Live) that only handles speech and delegates every real request to the eve agent.

| Usage Pattern | Provider | Files | Purpose |
|---|---|---|---|
| Root procurement agent | vercel_ai (eve) / tencent/hy4-flash | `agent/agent.ts`, `agent/instructions.md`, `agent/lib/zeke/models.ts` | Multi-step tool-calling agent: stock checks, restock proposals, supplier shortlists, RFQs, quote comparison, PO drafting, plus prose replies to the buyer. |
| Supplier discovery subagent | vercel_ai (eve) / tencent/hy4-flash | `agent/subagents/discover_suppliers/agent.ts`, `agent/subagents/discover_suppliers/instructions.md` | Runs web_search and places_search, vets 3-6 candidate suppliers, returns JSON with source URLs. |
| Quote document extraction subagent | vercel_ai (eve) / google gemini-3.5-flash-lite | `agent/subagents/parse_quote/agent.ts`, `agent/subagents/parse_quote/instructions.md`, `agent/subagents/parse_quote/tools/load_attachment.ts` | Loads one quote file and extracts supplier, lines, totals, VAT, delivery, payment terms and a confidence score as JSON. |
| Realtime voice front end | openai (gpt-live-1 via AI Gateway) | `apps/web/components/zeke/voice-call.tsx`, `apps/web/lib/zeke/voice-config.ts` | Speech in/out and turn-taking; delegates every real request to the eve agent. |

## Summary

| Metric | Value |
|---|---|
| Files scanned | 257 |
| Files with AI API calls | 3 |
| Total integration opportunities | 3 |
| Providers detected | vercel_ai (eve, google gemini-3.5-flash-lite), vercel_ai (eve, tencent/hy4-flash) |

### Call Complexity Breakdown

| Complexity | Count |
|---|---|
| moderate | 1 |
| highly_complex | 1 |
| complex | 1 |

## Prompt tuning status

> **Do not ship prompts, rubrics or tool descriptions written for another model as-is** (GPT, Claude, Jev, ...). They are drafts. Run `/slm-agent:optimize` on each call site against your own samples, then use the tuned winner. A call site is only **Ready** once it is Tuned (or you explicitly waive tuning).

**3 of 3 call sites are untuned.**

| File | Line | Opportunity | Status |
|---|---|---|---|
| `agent/subagents/parse_quote/agent.ts` | 8 | extraction | **Untuned** |
| `agent/agent.ts` | 5 | tool_routing | **Untuned** |
| `agent/subagents/discover_suppliers/agent.ts` | 7 | tool_routing | **Untuned** |

## 1. Replace Tool-Routing Calls with `sd_toolcall`

**Estimated savings: $0.05/1M input, $0 output; ~750 ms median**

| File | Line | Complexity | Confidence |
|---|---|---|---|
| `agent/agent.ts` | 5 | highly_complex (5/5) | low |
| `agent/subagents/discover_suppliers/agent.ts` | 7 | complex (4/5) | low |

**Action:** Replace the frontier LLM call with a POST to `/v1/chat/completions` (`model: "toolcall"`) using the same `messages` and `tools`; read the single `tool_calls[0]`. Keep a frontier model for any step that writes prose.

## 2. Replace Extraction Calls with `sd_extract`

**Estimated savings: ~95% per call**

| File | Line | Complexity | Confidence |
|---|---|---|---|
| `agent/subagents/parse_quote/agent.ts` | 8 | moderate (3/5) | medium |

**Action:** Replace the frontier LLM call with a POST to `/v1/chat/completions` (`model: "extract"`).

## 3. Complex Call Decompositions

The following calls handle multiple tasks in a single LLM prompt.
Breaking them into focused sub-calls reduces cost and improves reliability.

### `agent/subagents/parse_quote/agent.ts` (line 8)

**Complexity:** moderate (3/5)
**Reasons:** Document extraction of nested line items plus a judgement step (confidence score and mismatch notes vs. the buyer's request).; Input is multi-format (PDF, image, CSV, XLSX) and arrives via a tool call.

| Step | Purpose | Handler | Notes |
|---|---|---|---|
| 1 | Pull supplier, currency, line items, subtotal, VAT rate, total, delivery, payment terms, validity from the document | ScaleDown `sd_extract → POST /v1/chat/completions (model: extract)` | sd_extract with document input and an inlined json_schema (no $ref). |
| 2 | Compare the extracted lines with the buyer's item and quantity, set confidence and write the mismatch note | Frontier LLM | Judgement over the request; keep on the existing model, or compute deterministically in code. |

## 4. Model limits and what is NOT a fit

| Model | Endpoint | Limits |
|---|---|---|
| `sd_classify` | POST /classify (also POST /v1/scaledown, the Jev-compatible Decisions API) | Single-label: up to 20 labels. Multi-label (`multi_label: true`): up to 16 labels. Every label needs a rubric: a positive yes/no question. `chunks` batches up to 50 inputs against one label set (profile billed once). `reasoning` defaults to true and roughly doubles billed input tokens; send false unless you read it. |
| `sd_extract` | POST /v1/chat/completions (model: extract) | Define fields with `response_format` json_schema (preferred) or a flat top-level `entities` map. Up to 30 distinct values returned per entity type. Enum / oneOf-const properties are routed to the classifier (2-20 labels each). `$ref` / `$defs` are not supported: inline the schema. `threshold`, `top_n`, `context_chars`, `document`, `document_mime_type` are passed via extra_body. |
| `sd_summarize` | POST /v1/chat/completions (model: summarize) | `max_tokens` is capped at 1000 (default). `finish_reason: "length"` means the summary was cut off. System message carries optional style/focus instructions; last user message is the text. |
| `sd_toolcall` | POST /v1/chat/completions (model: toolcall) with `tools` | Exactly ONE tool call per response: no parallel tool calls. 1-64 tools per request, unique names, `type: "function"` only. Always returns a tool call (`content` is always null); cannot decline. `tool_choice: "none"`, `stream: true` and `response_format` are rejected (400). Sampling params are accepted but ignored. Arguments always validate against the tool's JSON Schema. |
| `sd_compress` | POST /compress/raw/ | Compresses `context`; the `prompt` (question) is kept intact and must still be sent to your LLM. Result is nested under `results`: check `results.success`, fall back to the original context if false. |

**Keep these on a frontier LLM:**

- Streaming responses (toolcall does not stream).
- Parallel tool calls in a single response (toolcall returns exactly one).
- Free-form generation, chat, code writing, reasoning chains: keep a frontier LLM.
- Calls whose prompt mixes several tasks: decompose first; only move the narrow sub-tasks.

### What to tune per model

| Model | Prompt surface | Metric | First levers |
|---|---|---|---|
| `sd_classify` | label names + per-label rubrics (+ optional system_prompt) | Macro-F1 + confusion matrix (single-label); per-label precision/recall at the chosen threshold (multi-label); calibration (Brier / reliability) for noul-style yes/no questions; expected-value error for ordered scores | Rewrite each rubric as a specific positive yes/no question (no negations); Make rubrics independent: remove overlap that splits probability mass |
| `sd_extract` | entity names + descriptions (+ system instruction) | Per-field precision / recall / F1 with a real-vs-empty split (a field can't look good by returning nothing); exact-match for classification keys | Phrase descriptions as instructions ('Find the first and last name of the person'), not bare nouns; Use lowercase / Title Case labels; test synonyms for the label name |
| `sd_summarize` | system-message instructions (style, focus, length) | Faithfulness (no unsupported claims) + ROUGE vs. baseline + length/format compliance + truncation rate | State format and focus explicitly (bullets, audience, what to omit); Cap length via max_tokens (<= 1000) and watch finish_reason |
| `sd_toolcall` | tool names/descriptions, parameter descriptions/enums, system disambiguation rules | Tool-name accuracy + argument exact-match + schema-valid rate (BFCL-style), plus latency | Put formats in parameter descriptions ('city and state, e.g. Portland, OR'); Use enum for closed vocabularies; describe units/conventions |
| `sd_compress` | compression rate + what is passed as `prompt` vs `context` | Compression ratio AND downstream answer correctness with your LLM (never ratio alone) | Sweep `rate` ('auto' vs fixed values); Make sure the question goes in `prompt`, bulk text in `context` |

## ScaleDown HTTP API

All ScaleDown SLMs are called via REST. No SDK required.

**Base URL:** `https://api.scaledown.ai`
**Auth:** `x-api-key: $SCALEDOWN_API_KEY` (`/v1/chat/completions` also accepts `Authorization: Bearer $SCALEDOWN_API_KEY`)
**Docs:** https://docs.scaledown.ai/api-reference/

### sd_classify

```http
POST /classify
Content-Type: application/json
x-api-key: $SCALEDOWN_API_KEY

{
  "text": "<input text>",
  "labels": [
    { "name": "billing",   "rubric": "Does this describe a billing issue?" },
    { "name": "technical", "rubric": "Does this describe a technical issue?" }
  ],
  "reasoning": false
}
```

`reasoning` defaults to `true`, which adds a written explanation and roughly doubles the billed input tokens. Send `false` unless you read the `reasoning` field.

Response: `{ "top_label": "billing", "scores": { "billing": 0.99, "technical": 0.01 }, "labels": [...], "results": [...], "chunk_count": 1, "input_tokens": 250, "reasoning": "", "ocr_text": null }` — read `top_label` (and `scores` for the full distribution).

### sd_extract

```http
POST /v1/chat/completions
Content-Type: application/json
x-api-key: $SCALEDOWN_API_KEY

{
  "model": "extract",
  "messages": [
    { "role": "system", "content": "<optional global instruction>" },
    { "role": "user",   "content": "<input text>" }
  ],
  "entities": {
    "Name":  "Full name of a person",
    "Email": "Email address"
  }
}
```

Response: a standard `chat.completion`. The result is a JSON **string** in `choices[0].message.content`; parse it to get `{ "entities": [{ "text": "Alice", "type": "Name", "confidence": 0.98, "start": 0, "end": 5, "context": "..." }], "structured_result": null, "input_tokens": 229, "ocr_text": null }`. Group `entities[]` by `type` to get per-field values (up to 30 distinct values per type). `structured_result` is `null` for flat fields like these; it is only filled for nested object or array schemas.

### sd_compress

```http
POST /compress/raw/
Content-Type: application/json
x-api-key: $SCALEDOWN_API_KEY

{
  "context": "<retrieved documents or long background text>",
  "prompt":  "<user query or instruction>",
  "scaledown": { "rate": "auto" }
}
```

Response: `{ "results": { "success": true, "compressed_prompt": "...", "original_prompt": "...", "original_prompt_tokens": 4200, "compressed_prompt_tokens": 1400, "compression_ratio": 0.33 }, "successful": true, "total_original_tokens": 4200, "total_compressed_tokens": 1400, "num_successful": 1, "latency_ms": 52, "model_used": "gpt-4o" }`

The compression result is nested under `results` (a single object). Check `results.success`, then send `results.compressed_prompt` (the compressed **context**; the prompt is not folded in) together with your original prompt to the LLM.

### sd_summarize

```http
POST /v1/chat/completions
Content-Type: application/json
x-api-key: $SCALEDOWN_API_KEY

{
  "model": "summarize",
  "messages": [
    { "role": "system", "content": "Be concise." },
    { "role": "user",   "content": "<document to summarize>" }
  ],
  "max_tokens": 1000
}
```

Response: a standard `chat.completion`. Parse `choices[0].message.content` (a JSON string) to get `{ "summary": "...", "input_chars": 4200, "output_chars": 380, "latency_ms": 120, "input_tokens": 1050, "finish_reason": "stop", "notice": null, "ocr_text": null }` and read `summary`. `max_tokens` is capped at 1000; `finish_reason: "length"` means the summary was cut off.

### sd_toolcall

```http
POST /v1/chat/completions
Content-Type: application/json
x-api-key: $SCALEDOWN_API_KEY

{
  "model": "toolcall",
  "messages": [{ "role": "user", "content": "Book Le Petit Bistro for 2 tonight at 8pm" }],
  "tools": [{ "type": "function", "function": { "name": "book_restaurant", "description": "Book a table", "parameters": { "type": "object", "properties": { "restaurant": { "type": "string" }, "party_size": { "type": "integer" }, "time": { "type": "string" } }, "required": ["restaurant", "party_size", "time"] } } }]
}
```

Response: a standard `chat.completion` with `content: null` and exactly one `choices[0].message.tool_calls[0]` (`function.name` is always one of your tools; `function.arguments` is a JSON string that validates against its schema). `finish_reason` is always `"tool_calls"`. Not supported (400): `stream`, `response_format`, `tool_choice: "none"`, empty `tools`; max 64 tools. Accepts text, image (url/base64) and file inputs in messages.

### Decisions API (Jev-compatible classify)

```http
POST /v1/scaledown
{ "model": "classify-1", "state": "<text>", "questions": { "category": { "type": "choice", "criteria": { "billing": "..." } }, "angry": { "type": "noul", "instructions": "..." }, "severity": { "type": "score", "criteria": ["low", "mid", "high"] } } }
```

Response: `{ "answers": { "category": { "type": "choice", "choice": "billing", "probabilities": {...}, "confidence": 0.9 }, "angry": { "type": "noul", "noul": 0.12 }, "severity": { "type": "score", "score": 1.43 } }, "usage": {...} }`

### Batch API

```http
POST /v1/batches        # JSONL, max 50 lines: {"custom_id","method":"POST","url":"/v1/chat/completions","body":{"model":"extract|summarize|classify", ...}}
GET  /v1/batches/{id}   # poll until status is completed | failed
GET  /v1/batches/{id}/output   # JSONL, one line per custom_id; parse choices[0].message.content as JSON
```

### OpenAI SDK / OpenRouter

Point an unmodified OpenAI client at `https://api.scaledown.ai/v1` with your ScaleDown key and `model` set to `extract`, `summarize` or `toolcall` (`-1` suffix pins version 1). Also listed on OpenRouter as `scaledown/<model>`.

### Errors

| Status | Meaning | Fix |
|---|---|---|
| 401/403 | Missing or wrong key | Send the key in `x-api-key` (chat completions also accepts `Authorization: Bearer`) |
| 404 / DNS | Wrong host or path | The API host is api.scaledown.ai; check the path (e.g. /v1/chat/completions, /classify) |
| 400 | Contract violation | Toolcall: non-empty tools, no stream/response_format/tool_choice none. Batch: <= 50 items, model must be extract/summarize/classify |
| 422 | Malformed body | classify: labels need name+rubric and <= 20; extract: classification key needs 2-20 labels; unreadable document |
| 429 / 503 | Backpressure | Retry with exponential backoff + jitter; never silently fall back to a wrong answer |
| 502 | Transient upstream | Idempotent: safe to retry with backoff |

Get a free API key (50M tokens free) at: https://scaledown.ai/dashboard

---
*Generated by ScaleDown Migration Agent at 2026-12-02T09:34:14.966Z · Report schema v1*
