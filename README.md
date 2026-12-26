# Zeke

Zeke is a purchasing assistant for small businesses. The buyer says what they need ("20 litres of hand sanitiser by Friday"). Zeke finds suppliers, asks them for quotes by email, WhatsApp or SMS, reads the replies (including PDF and spreadsheet quotes), compares them and drafts the purchase order. Nothing goes to a supplier without the buyer's yes.

Live demo: https://zeke-six.vercel.app (demo company: Oasis Clinics, Dubai, AED).

## What it does

- **Buy something:** a plain-English request becomes a structured purchase with a quantity, a deadline and a budget.
- **Find suppliers:** it looks in known suppliers first, then searches the web and Google Places, and vets what it finds.
- **Ask for quotes:** it sends quote requests on each supplier's channel after the buyer approves the shortlist, and chases suppliers who haven't replied.
- **Read replies:** inbound email, WhatsApp and SMS are filed on the right purchase. Attached quotes are parsed into lines and totals.
- **Compare and recommend:** price, delivery date and terms side by side, with a pick and the reason for it.
- **Order:** it drafts a PO with VAT. Orders over the company's limit, missed delivery dates and template leftovers are blocked in code, not just in the prompt.
- **Restock:** a daily 06:00 check flags low stock and proposes reorders.
- **Talk to it:** chat on every screen (with live OpenUI blocks whose buttons run real actions), and voice at `/talk` using the browser's own free speech.

Every action Zeke takes is written to the audit log.

## Stack

- **Agent:** [eve](https://www.npmjs.com/package/eve), in `agent/`. It has one tool per file, subagents for quote parsing and supplier discovery, approvals, and a schedule.
- **App:** Next.js 16 in `apps/web/`, using BoardUI components and Tailwind v4.
- **State:** one versioned JSON document in Neon (or a local file when `DATABASE_URL` is unset).
- **Channels:** email through Resend with React Email templates (`agent/lib/zeke/emails/`), the WhatsApp Cloud API, and Twilio SMS and calls.
- **Hosting:** one Vercel project; `vercel.ts` wires eve into the web service.

See [docs/architecture.md](docs/architecture.md) for the layout and the invariants.

## Run it locally

Use Node 22 or later.

```bash
npm install
```

```bash
npm run dev:all
```

`dev:all` runs the agent and the app together through `vercel dev`. To run them separately, use `npm run dev:eve` and `npm run dev:web`.

With no environment variables set, Zeke uses a local state file and simulates every outbound message, so it is safe to try. Copy the variables you need into `.env.local`:

| Variable | For |
| --- | --- |
| `AI_GATEWAY_API_KEY` or `GOOGLE_GENERATIVE_AI_API_KEY` | The agent's models |
| `DATABASE_URL` | Neon state (otherwise `ZEKE_STATE_FILE` or the default local file) |
| `ZEKE_EMAIL_ENABLED=1`, `RESEND_API_KEY`, `ZEKE_FROM_EMAIL`, `RESEND_WEBHOOK_SECRET` | Real email out and in |
| `ZEKE_REPLY_TO` | Where supplier replies go when `ZEKE_FROM_EMAIL` is a shared sender such as `onboarding@resend.dev` (optional) |
| `ZEKE_OWNER_EMAILS` | Addresses that get real email in test mode |
| `ZEKE_WHATSAPP_ENABLED=1`, `WHATSAPP_*` | WhatsApp ([setup](docs/whatsapp-setup.md)) |
| `ZEKE_PHONE_ENABLED=1`, `TWILIO_*` | SMS and calls ([setup](docs/voice-setup.md)) |
| `GOOGLE_PLACES_API_KEY` | Supplier discovery near the business |
| `THESYS_API_KEY` | Backup model for chat and Insights when no Google key is set (optional) |
| `ZEKE_CHAT_PROVIDER` | Set to `cloudflare` to try chat on Cloudflare Workers AI. Needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` (optional, off by default) |
| `ZEKE_VOICE_ENABLED=1` | Paid GPT-Live voice instead of free browser voice (optional) |

## Checks

```bash
npm run eval:fast
```

The evals drive a real agent server in isolation (empty database, local state, channels off). `npm run eval:list` lists them; `node scripts/eval.mjs --tag safety` runs the approval and cap checks.

## Docs

- [Architecture](docs/architecture.md)
- [WhatsApp setup](docs/whatsapp-setup.md)
- [Voice and phone setup](docs/voice-setup.md)
- [Omnea teardown and roadmap](docs/omnea-video-teardown.md)
