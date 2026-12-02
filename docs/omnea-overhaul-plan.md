# Zeke overhaul, modelled on Omnea (2 Dec 2026)

Lawrence asked for Zeke to copy how Omnea organises procurement, features included, wherever it makes sense for an agent buying for an SMB. This plan comes from Omnea's official product screenshots (home, intake, approvals, PO creation, supplier repository, reporting, AI and agent library) and their "Agentic Operating System" launch post. Their demo videos couldn't be watched this session (the video model was overloaded); the screenshots already show every screen below.

We copy Omnea's **structure, flows and features**. We keep **Zeke's own name, character, tangerine accent and zinc look**. No Omnea logos, copy or assets.

## What Omnea does that we adopt

| Omnea pattern | What it looks like | Zeke version |
|---|---|---|
| Quiet shell | Icon rail grouped by dividers; thin top bar with breadcrumb, then bell · help · avatar | Same. Rail: Home, Tasks · Requests, Stock, Suppliers, Inbox · Settings (gear) at the bottom. Top bar gets **Ask Zeke** |
| One front door | "What can we help you with?" box with quick-start chips and request types | Already on Home; chips come from live state |
| **Agents return finished work** | Agent cards: small agent label, one-line headline, short status, **Suggested next steps** you click, "N sources checked" | Every Zeke step posts a card like this, on the request **and** in chat: "Zeke · Sourcing: 3 suppliers found, 2 approved, 1 new · Approve and send →" |
| Agent library | Settings → Agents: named specialists, each with a one-line job | Zeke's specialists: Intake, Sourcing, Outreach & chasing, Quote reader, Award & PO, Stock watch. Each shows what it may do alone versus what it asks first, last run, and corrections |
| Request record | Back · title · ID · **Est. completion**; tabs Overview / My tasks / Submissions / Documents / Risk; Summary column; **Action needed** banner; **horizontal workflow** with an owner per step (people and agents) | Tabs: **Overview · Tasks · Suppliers & quotes · Messages · Documents · Activity**. Workflow steps owned by You, Zeke (agent) or Supplier, with "Done today" or "Due Fri" |
| My tasks | Left list of sub-steps (✓ Supplier details, ○ Agreement, ○ PO details), form on the right | Tasks tab: ✓ Confirm spec → ○ Approve suppliers → ○ Approve PO, each opening its decision in place |
| Task list | Tabs Assigned to me / My team / All; rows grouped; columns request · supplier · status pill · assignee | **Home becomes Tasks**: tabs Needs you / With Zeke / Done; grouped by stage; request · suppliers · status · due · action |
| PO record | "PO-1001 · Open"; Total / Invoiced / Paid tiles over one bar; details list; line items | PO record: Total incl. VAT / Sent / Delivered, then details and line items |
| Supplier repository | Full-width table; tabs (Legal entities, Groups, Managed by me, Tier 1–3); status filter; spend, owner, risk count | Tabs **All · Approved · To review · Preferred**; columns: on time, replies, orders, spend, channel, open issues |
| Supplier record | Logo · name · Active; tabs Overview · Activity · Documents · Finance · Insights · Risk · People | Tabs **Overview · Activity (all channels) · Purchases · Quotes · Notes** |
| Approve where you are | Slack/Teams approvals with the same summary | Approvals inside the **Zeke panel** and chat, then WhatsApp and email later |
| Governance | Autonomy levels, a rationale for every action, full audit trail | Settings → Agents sets what Zeke may do alone; every card shows "why"; the audit log moves to Settings |

## The Zeke panel (Shopify Sidekick style)

- **Ask Zeke** in the top bar (and ⌘J) opens a right-hand panel on every page. It's the same conversation wherever you are, kept across pages.
- **It knows where you are.** On a request it offers "Ask about Hand sanitiser". On Stock: "Reorder low items?".
- **Work happens inside it.** Zeke's agent cards appear live as it works: searching suppliers, shortlist found, quotes coming in, PO drafted. Every decision is a button in the card (approve suppliers, send, approve PO, answer a question), using the same actions as the record page, so chat and record never disagree.
- **One stage at a time.** Cards follow the stage gates: search, then approve, then send, then quotes, then award, then PO. Nothing jumps ahead (fixed in code this session).
- **History:** past chats sit in the panel's history list, so Chat Archive leaves the rail.

## Settings (gear)

Business profile (name, delivery address, Zeke's email and WhatsApp, VAT, spend cap, chase limit) · Channels (email, WhatsApp and phone: live or off, the sending address, and a **test recipient** so you can see real sends) · Agents · Audit log · Appearance.

## Inbox

Grouped **by purchase** (Merlin and Omnea organise around the request, not the mailbox). Each purchase is a section with its stage pill. Under it, one row per supplier with status (Quote in, Needs reply, Waiting) and a one-line summary. The thread shows message cards with a channel icon and parsed quotes inline; the context column shows the supplier and the purchase. The reply box gets a **Reply via Email / WhatsApp / SMS** switch.

## Build order

1. **Shell, Zeke panel and Settings** (business profile, channels, audit log, appearance).
2. **Live agent cards** (one component used in the panel, chat and record) and the **request record** with tabs, workflow strip, Tasks.
3. **Home as Tasks**, **Suppliers repository and record**, **Inbox grouped by purchase**.
4. **Agent library** and **PO record**.

Each step ships as its own PR with screenshots, light and dark, desktop and phone.

## Already fixed this session (branch `zeke-in-chat`)

- Approving the shortlist closes the supplier search first; no sending while still searching.
- Every simulated send states why (no email on file, demo address, channel off). Real email does work: two quote requests were delivered to the owner's Gmail on 30 Nov and 1 Dec.
- If Zeke is unreachable, messages are queued and delivered later, never lost. The UI says the decision is saved. Zeke stops cleanly when stuck.

Sources: [Omnea home](https://www.omnea.co/), [Omnea AI](https://www.omnea.co/products/omnea-ai), [Intake](https://www.omnea.co/products/intake-management), [Approval workflows](https://www.omnea.co/products/approval-workflows), [PO creation](https://www.omnea.co/products/po-creation), [Supplier repository](https://www.omnea.co/products/supplier-repository), [Reporting](https://www.omnea.co/products/reporting), [Launch post](https://www.omnea.co/blog/introducing-the-agentic-operating-system-for-procurement), [Omnea on YouTube](https://www.youtube.com/results?search_query=omnea+procurement+demo).
