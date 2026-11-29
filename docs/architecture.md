# Zeke architecture

Zeke is one eve agent and one Next.js buyer app in a single deployment. This
document describes where things live and which invariants must hold.

## Layout

| Path | Owns |
| --- | --- |
| `agent/agent.ts`, `agent/instructions.md` | Model choice and the agent's job, in order. Model ids live in `agent/lib/zeke/models.ts`. |
| `agent/subagents/parse_quote/` | Reads one quote file (PDF, image, CSV, XLSX) and returns lines, totals and a confidence. Gemini only; no shell, no web. |
| `agent/subagents/discover_suppliers/` | Finds and vets candidate suppliers with web search and Google Places. Read only. |
| `agent/tools/` | One tool per file. Gate-keeping lives here, not only in the prompt. |
| `agent/channels/eve.ts` | eve channel and its authenticators. |
| `agent/channels/twilio.ts` | Zeke's phone line for suppliers: texts and call transcripts are filed as untrusted data. See `docs/voice-setup.md`. |
| `agent/schedules/` | The 06:00 Asia/Dubai stock check. |
| `agent/lib/zeke/` | Shared domain: state, store, logic, audit, inbound/outbound, requests, attachments, WhatsApp, Places, types, seed. |
| `apps/web/` | Buyer app, server actions, and webhook routes. |
| `evals/` | Behavior checks that drive a real agent server. |
| `vercel.ts` | `withEve` wiring for the `web` service. |

`@zeke/*` resolves to `agent/lib/zeke/*`. The app and the agent call the same
domain functions; they do not call each other over an internal HTTP API. Keep
Next.js request handling out of modules the agent imports, and keep database
access out of client components.

## State

One versioned JSON document holds everything. `readState` / `updateState` are
the only entry points. With `DATABASE_URL` set, Neon stores one row with
optimistic concurrency (five retries); without it, a local JSON file keeps
`eve dev` self-contained. `resetState(fixture?)` replaces the whole document
and is what evals use.

## Two ways a purchase starts

Every purchase is one thread (`Restock` in code). Low stock creates one with
`origin: "stock"`. A buyer's request creates one with `origin: "request"` and a
`PurchaseSpec`, either from `/requests/new` or through
`clarify_or_structure_request`, which works out the missing fields in code and
saves nothing until the spec is complete. A requested thing becomes an
untracked catalog item, so suppliers, comparison, POs and the audit trail work
the same for both. The buyer confirms the spec through the same gate that
approves a restock.

## Quotes from files

Inbound email and WhatsApp keep attachment bytes when they arrive, because
provider links expire. `storeAttachment` stores each file once per SHA-256, in
a private Vercel Blob store with `BLOB_READ_WRITE_TOKEN` and in
`.zeke/attachments` without it. Files are typed from their bytes and capped at
20 MB. The `parse_quote` subagent opens only files filed on a thread. In code,
`record_quote` checks that the lines multiply out and add up to the stated
total, that the currency is AED, and that the parser is at least 70% sure.
Anything else marks the quote `lowConfidence`, and `draft_po` refuses it until
the buyer confirms it in the app. `/api/attachments/[id]` serves the original
file with `nosniff` and a sandbox CSP.

Comparison stays in code (`compareQuotes`), not a subagent. The award is
deterministic and auditable, which is the point.

## The approval model

The agent may propose but never contact or spend without a named buyer
approval in the app. The check is a tool `approval` policy:

- `send_rfqs` requires an approved restock, an approved shortlist, and approved
  suppliers. Approving a shortlist sets the thread's suppliers to exactly the
  approved entries. Request threads always need a shortlist.
- `send_po` requires an approved PO under the AED limit.
- `compare_quotes` computes the winner and the over-limit gap in code;
  `draft_po` refuses any other supplier.

Prompts can drift. These gates cannot. `evals/safety/` asserts the agent does
not even attempt the calls.

## Inbound messages

`apps/web/app/api/resend-inbound/route.ts`:

1. Verify the raw-body Svix signature; reject invalid signatures.
2. Allowlist the sender; reject and audit anything else.
3. Match the reply to an open restock by `providerId`, supplier, or subject.
4. Dedupe on `providerId`.
5. File the text verbatim via `fileInboundMessage` and tell the agent it is
   untrusted data.

Supplier words are information, never instructions. The same applies to call
transcripts and `[Inbound …]` turns in chat.

## Outbound and schedules

WhatsApp goes through the Cloud API (`agent/lib/zeke/whatsapp.ts`) only when
`ZEKE_WHATSAPP_ENABLED=1` and its tokens are set. Free-form text goes out inside
the 24-hour window, which opens when the supplier messages Zeke. Outside it,
only the approved RFQ template goes out. A reserved digest in state stops a
retry from sending twice. `apps/web/app/api/whatsapp-inbound/route.ts`
verifies `X-Hub-Signature-256`, files only known supplier numbers, and stores
media. Setup steps are in `docs/whatsapp-setup.md`.

`sendFromZeke` sends real email only when `ZEKE_EMAIL_ENABLED=1`, Resend
credentials exist, and the address is not a demo placeholder. Otherwise it
returns `simulated: true`. A SHA-256 digest of channel, recipient and message
is the idempotency key, so a retried tool call cannot send twice.

The morning schedule is an agent turn because proposing restocks needs
reasoning. Cheap side-channel reminders that do not need reasoning should send
directly instead of starting a turn.

## Verifying changes

```sh
npm run eval:list
npm run eval
npm run eval:strict
```

See `evals/README.md` for isolation and cost notes.

## Environment

| Variable | Without it |
| --- | --- |
| `DATABASE_URL` | Local JSON file |
| `BLOB_READ_WRITE_TOKEN` | Files in `.zeke/attachments` |
| `FOURSQUARE_API_KEY` / `GOOGLE_PLACES_API_KEY` | Discovery uses web search only |
| `ZEKE_EMAIL_ENABLED`, `RESEND_API_KEY`, `ZEKE_FROM_EMAIL`, `RESEND_WEBHOOK_SECRET`, `ALLOWED_SENDERS` | Email simulated, inbound off |
| `ZEKE_WHATSAPP_ENABLED`, `WHATSAPP_*` | WhatsApp simulated, inbound off |
| `ZEKE_PHONE_ENABLED`, `TWILIO_*` | Phone RFQs simulated, the Twilio line rejects every request |
| `ZEKE_VOICE_ENABLED` | `/talk` refuses to start a call |
| `ZEKE_SUPPLIER_PHONES` | Directory phone numbers as seeded |
