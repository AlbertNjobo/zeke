# Zeke architecture

Zeke is one eve agent and one Next.js buyer app in a single deployment. This
document describes where things live and which invariants must hold.

## Layout

| Path | Owns |
| --- | --- |
| `agent/agent.ts`, `agent/instructions.md` | Model choice and the agent's job, in order. |
| `agent/tools/` | One tool per file. Gate-keeping lives here, not only in the prompt. |
| `agent/channels/eve.ts` | eve channel and its authenticators. |
| `agent/schedules/` | The 06:00 Asia/Dubai stock check. |
| `agent/lib/zeke/` | Shared domain: state, store, logic, audit, inbound/outbound, types, seed. |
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

## The approval model

The agent may propose but never contact or spend without a named buyer
approval in the app. The check is a tool `approval` policy:

- `send_rfqs` requires an approved restock, an approved shortlist, and approved
  suppliers.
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
