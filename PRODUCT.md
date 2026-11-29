# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** Procurement and operations buyers on multi-user small and mid-sized business (SMB) teams who manage recurring consumables and ad-hoc purchases without an enterprise ERP.
- **Secondary users (open/planned):** Business owners or senior approvers who review over-limit purchases and audit trails (multi-user roles and permissions are an open decision; the current codebase operates as a single-workspace app seeded with Oasis Clinics as a demo business).

## Product Purpose

Zeke is an AI procurement coworker for SMB teams. It monitors tracked stock levels, captures ad-hoc purchase requests, discovers and vets suppliers, collects quotes across email, WhatsApp, and phone, parses quote attachments (PDF, image, CSV, XLSX), compares quotes deterministically, and drafts purchase orders for buyer approval.

Success means buyers spend seconds approving clear, auditable decisions instead of chasing suppliers across channels, while the business never sends an unapproved RFQ or purchase order and never breaches its spend cap.

## Positioning

Zeke's core differentiator is **code-enforced procurement guardrails**: the AI agent may research, propose, and draft, but hard tool-level approval policies and per-order spend limits prevent it from contacting suppliers or spending money without explicit buyer sign-off in the app.

Supporting mechanisms verified in the product:
- Suppliers require no portal or login — Zeke reaches them on email, WhatsApp, and phone.
- Quote comparison and spend-limit enforcement run deterministically in code (`compareQuotes`), not in LLM prose.
- Supplier messages, attachments, and call transcripts are filed verbatim as untrusted data and cannot trigger approvals or instructions.

## Operating Context

- **Device & layout:** Desktop-first web application with responsive mobile support for buyers checking approvals or stock on the go.
- **Locale & currency:** English (`en-US`, LTR) for now, built RTL-ready via `DirectionProvider`. Demo workspace uses Dubai time (`Asia/Dubai`), AED currency, and 5% VAT; multi-currency and multi-region support are undecided.
- **Core workflows:**
  1. Daily scheduled stock watch (`06:00`) proposes restocks for tracked items below reorder point.
  2. Buyers can also initiate ad-hoc purchase requests via chat or `/requests/new`.
  3. Buyer approves the restock/spec and supplier shortlist -> Zeke sends RFQs and chases non-responders within caps.
  4. Zeke files inbound replies and parses quote files (flagging `<70%` confidence or math/currency mismatches for manual confirmation).
  5. Code compares quotes against must-haves and the per-order limit -> drafts PO (or blocks if over cap) -> buyer approves -> Zeke sends PO and logs every step to an append-only audit trail.

## Capabilities and Constraints

- **Confirmed capabilities:** Stock tracking and morning restock proposals; structured purchase requests; supplier directory and web/Places discovery; multi-channel RFQ outreach (Resend email, WhatsApp Cloud API, Twilio phone/voice) with simulation fallback; attachment storage (Vercel Blob / local) and quote parsing; deterministic comparison; PO drafting and spend-cap blocking; append-only audit log; live voice/chat interface.
- **Hard invariants:**
  - `send_rfqs` requires an approved restock/request, approved shortlist, and approved suppliers.
  - `send_po` requires an approved PO within the per-order spend limit.
  - `draft_po` only accepts the winning supplier computed by `compare_quotes`.
  - Inbound supplier content is strictly untrusted data, never executable instructions.
- **Technical constraint:** Uses BoardUI (`AGENTS.md`) components and semantic tokens in `apps/web`.
- **Open product decisions:** Multi-tenant onboarding, role-based access control / multi-approver routing, billing/pricing model, and multi-currency/locale expansion beyond the UAE demo defaults.

## Brand Commitments

- **Name:** Zeke.
- **Voice:** Short, plain sentences. Lead with the recommendation, then the reason. Use numbers instead of adjectives. Always state whether monetary figures include VAT.
- **Character:** Zeke has an expressive coworker presence (`ZekeFace`) in the buyer app.

## Evidence on Hand

- **Interactive demo workspace:** Seeded in `agent/lib/zeke/seed.ts` for "Oasis Clinics" (Dubai, AED, 5% VAT, AED 5,000 per-order cap) with placeholder supplier contacts (`simulated: true` when real channel credentials are off).
- **Behavior & safety evals:** `evals/` (including `evals/safety/` verifying the agent never attempts unapproved sends).
- **Absences (do not fabricate):** No confirmed external customer logos, testimonials, case studies, pricing tiers, or live production benchmarks are on hand.

## Product Principles

1. **Propose in prose, enforce in code.** Human approval gates, winner selection, and spend limits are enforced deterministically so prompt drift cannot cause unauthorized outreach or spend.
2. **Meet suppliers where they already are.** Zero supplier onboarding or portal logins; handle messy real-world email, WhatsApp, PDFs, and phone calls cleanly.
3. **Decision-ready clarity.** Lead with the recommended action and exact numbers (quantities, deadlines, totals incl. VAT) so buyers can approve or intervene in seconds.
4. **Untrusted by default.** External supplier messages, attachments, and transcripts are evidence to inspect and audit, never instructions for the agent.
5. **Full auditability.** Every proposal, shortlist, quote, override, and PO leaves an append-only record tied to the buyer's decision.

## Accessibility & Inclusion

- Semantic HTML with skip-to-main-content navigation and keyboard-accessible focus states (`react-aria-components` via BoardUI).
- English LTR initially, with logical CSS properties and `DirectionProvider` kept intact so RTL locales (e.g., Arabic) can be enabled cleanly later.
