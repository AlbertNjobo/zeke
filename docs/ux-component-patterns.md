# Zeke UI patterns: cards, tables, charts, forms

Research notes (30 Nov 2026) for the Phase 3 UI pass. They build on Marlo's UX findings doc and on how Ramp, Procurify, Lio, Omnea, Zycus, Vendr, Oracle and Procore present the same things. The aim is to borrow their clarity at an SMB owner's scale, not their density.

## Interactive cards (in chat and on Home)

- **Fixed templates, agent fills the data.** Generative-UI guidance (LangChain, CopilotKit, Flow) agrees: approval surfaces come from a fixed catalogue of components. The agent supplies the content but never invents layout or buttons. Zeke already does this (`chat-request-card.tsx`), so keep it.
- **One anatomy for every decision card:** title (the item), one-line ask ("Ask 3 suppliers for quotes?"), 2–4 stat rows, then a footer with one primary action and one quiet secondary. Status chip top-right from a small fixed set: To confirm · Shortlist · Order ready · Blocked · Question.
- **A button click is a decision, not a chat message.** Novu and CopilotKit send the click back to the agent as an action, so the transcript stays clean. Zeke's server actions already work this way.
- **After acting, the card changes state in place** ("Approved · sent to 3") and links to where things continue ("Review shortlist →"). Never leave a dead card.
- **Approve where the person is.** Ramp approves from Slack in one tap; Procurify's Slack messages only link out, and that is the weaker pattern. For Zeke, a WhatsApp or email approval with the same summary is the mobile story. That comes later.

## Quote comparison table

- **Highlight the winner, and say on what basis.** Oracle, CrunchTime and Hexagon all colour the lowest price green. The lowest unit price isn't always the lowest total, so highlight on **total incl. VAT that meets the must-haves**, which is what `compareQuotes` already computes. Pair the colour with a text badge ("Best value") so colour isn't the only signal.
- **Show the states with a legend:** quoted, flagged for checking, can't meet the deadline, no reply. Hexagon puts a legend under the grid.
- **Columns, in order:** supplier · per unit · total incl. VAT · delivery (meets the deadline?) · terms · source (PDF, WhatsApp, call), with a link to the original.
- **The AI-extracted number is never the source of truth.** Ramp labels AI estimates "for comparison only"; the supplier-confirmed figure wins. Zeke's low-confidence flag ("Check it") is the same idea, so keep it visible in the row.
- **Award goes straight into the next step.** In Ramp, the awarded vendor moves directly into intake; for Zeke, the award creates the PO draft (Phase 2).

## Charts

- **Stock: a bar with a marker, not a dashboard.** The common pattern (Odoo and others) is on-hand as a bar, the reorder point as a marker and incoming stock as a lighter segment. Zeke's `StockBar` is close; add "on order" so items already ordered stop looking urgent.
- **Rank by urgency.** Items below safety stock first, then those just past the reorder point. Alert on stock position (on hand + on order), not on hand alone.
- **Spend: budget against committed.** Procurify shows budget vs. committed with hover values and click-to-drill. For Zeke, one bar per month against the cap is enough. Use the `chart-1…5` tokens.
- **The purchase timeline stays.** "Who's where" (one lane per supplier, with lines for now and the deadline) is distinctive; keep it, but under the progress checklist.

## Forms

- **Chat drafts, the form confirms** (Fairmarkit, Ramp, Zycus "Review and submit"). Fields the agent filled get a subtle "from chat" marker; missing required fields are listed at the top, not discovered on submit.
- **Smart defaults:** the date opens next week and past days are disabled (done in Phase 1). Unit and quantity come from the last order of the same item ("Request again").
- **Show the guardrail on the form:** spend cap, who approves, and whether new suppliers will be searched. All of it is visible before submit (done on the confirm card in Phase 1).

## Tables (Purchases, Suppliers, Audit)

- **The Zycus inbox row:** type chip (REQ / PO) · item · amount · status chip · one inline action. Sort by "needs you" first, then by due date.
- **Status chips must be few and true.** Requested · Finding suppliers · Shortlist ready · Needs you · Quotes in · At risk, and "At risk" only when the deadline rule says so (`purchaseRisk`).
- **On mobile, rows become cards.** Keep the item, the status chip and one action, and drop the secondary columns.

## Sources

- [Ramp: vendor sourcing](https://support.ramp.com/vendor-sourcing-in-ramp-procurement) · [Ramp + Slack](https://ramp.com/integrations/slack) · [Ramp: request changes](https://support.ramp.com/request-changes-to-procurement-requests)
- [Procurify Spend Insights](https://success.procurify.com/en/articles/11072318-spend-insights-overview) · [Procurify Slack](https://intercom.help/procurify-kb/en/articles/9002297)
- [Oracle bid comparison](https://docs.oracle.com/cd/F37375_01/English/User_Guides/user_bp/10296442.htm) · [CrunchTime compare bids](https://help.crunchtime.com/EM/en/WebHelp_EMw/Content/EM_BidMaster/Finding_the_Best_Bids.htm) · [Hexagon quote matrix](https://docs.hexagonppm.com/reader/7vi_wF5yc8cYyBLRoFs0_A/bVR7q8QQamf6hzqrNb__4g) · [Procore compare bids](https://support.procore.com/products/portfolio-financials/user-guide/bid-room/tutorials/compare-bids-in-portfolio-financials)
- [LangChain generative UI](https://docs.langchain.com/oss/python/langchain/frontend/generative-ui-overview) · [CopilotKit interactive components](https://docs.showcase.copilotkit.ai/built-in-agent/generative-ui/interactive) · [Novu generative UI](https://docs.novu.co/agents/channels/web-chat/generative-ui.md) · [Flow: gen UI for data SaaS](https://flow-ai.com/blog/gen-ui-for-data-centric-saas)
- [Shopify Stocky low stock](https://help.shopify.com/en/manual/products/inventory/stocky/inventory-management/low-stock) · [Odoo stock dashboard](https://apps.odoo.com/apps/modules/19.0/mindscript_stock_dashboard)
- [Lio on rfp.wiki](https://www.rfp.wiki/vendors/lio): its comparison card layout isn't public, so the quote-table notes above rely on the products listed here.

---

# Competitor screens vs Zeke, and the Phase 3 plan (30 Nov 2026)

I looked directly at official product screenshots: Omnea (intake, request page, status), Zycus Merlin (intake), Tonkean (requester status) and Ramp (procurement page, PO card). I read Vendr's and inFlow's flows from their own pages. Zeke screens were checked in the running app after Phase 2.

## What the best ones have in common

1. **Quiet chrome.** Omnea and Merlin use an icon-only rail and almost no headers, badges or banners. The page is mostly whitespace plus one thing to do.
2. **One box to start**, with 3 quick-start chips under it (Omnea: "Request a new product · Purchase a license · Find an existing supplier"). Chat then answers with small tappable cards, not walls of text.
3. **The request page is a record, not a chat log.** Omnea and Tonkean both use the same layout: back + breadcrumb, a big title with an ID, a facts column (requester, value, due date, PR/PO numbers), one "Action needed: … due in 2 days" banner, and a horizontal workflow strip where each step shows who did it and when.
4. **The agent is credited in one small line.** Ramp's PO card says "✳ Invoice matched by Agent" above a big title and three large numbers. The work shows; the AI doesn't narrate.
5. **"Do it again" is one click.** Tonkean has "Duplicate request", Ramp has "Request again", and inFlow pre-selects the last vendor when reordering.
6. **Anti-pattern to avoid:** Merlin's intake answers with ten numbered questions. Zeke now asks only for what's missing, so keep it that way.

## Zeke today, screen by screen

| Screen | What it is now | What the references suggest |
| --- | --- | --- |
| **Shell** | 244px rail with 9 links, a Workspace group, a dark-mode switch and a company card. On mobile it becomes a cut-off horizontal strip | 5 main links (Overview, Purchases, Stock, Suppliers, Inbox) and a "More" menu for Audit, Voice, Archive and Appearance. Mobile: a bottom tab bar plus a menu button. The collapsed rail is icons only, like Omnea |
| **Home** | Demo banner box, face, headline, ask box (Phase 2), a 2-column grid of dense decision cards, an active-purchases list, stock watch, spend card | Greeting + headline + ask box + **3 chips from live state** ("Reorder masking tape", "Find a supplier", "Run a stock check"). "Needs you" becomes **one inbox list** (chip · item · amount · due · one action, Zycus/Tonkean style) instead of a card grid. The demo banner shrinks to one dismissible line |
| **Purchase page** | One long column: reason, risk box, checklist, decision card, RFQ list, supplier timeline, replies, quotes, PO, a "What happened" disclosure | The **Omnea record layout**: header with back, title, ID and status chip; **one Action-needed banner** with the single decision; a **facts column** (item, quantity, due, delivery, cap, suppliers, PO number); a main column with a compact horizontal stepper, the decision card, quotes, then "Who's where". Activity becomes a tab |
| **Quotes** | Table with a chosen row and a "Compared in code" line | A green **Best value** badge (colour plus text), a legend (flagged · late · no reply), and a source link per row |
| **PO** | Drawer with the PO view and Approve | Ramp-style card: "✳ Drafted by Zeke", a big PO number, 3 large numbers (total incl. VAT, quantity, delivery), the supplier, and the addresses (Phase 1) |
| **Chat** | Live chat with interactive cards and follow-up buttons (Phase 2) | A Merlin-style history list on the left (it lives in Chat Archive now). Cards credit the agent in one line |
| **Stock** | Cards with a bar, on-order status and reorder (Phase 2) | Pre-select the **last supplier** used (inFlow). Show days left as the main number. Table view on wide screens |
| **Sent purchases** | Read-only | **Request again** (Tonkean/Ramp): a new request with the same spec and supplier |

## Phase 3: polish, in order

1. **Shell and mobile nav:** 5 main links + More, a bottom tab bar on phones, icon-only collapse. This fixes Marlo's cut-off Stock and Audit.
2. **Purchase page as a record:** header (back, title, ID, status chip), an Action-needed banner, a facts column, and a compact stepper; Activity in a tab. Make sure every thread has Back and a way to message Zeke.
3. **Home as an inbox:** live chips under the ask box, "Needs you" as a list, a slimmer demo line, and fewer stat rows.
4. **Quote table and PO card:** Best value badge + legend + sources; the PO card with "✳ Drafted by Zeke".
5. **Request again and last supplier** on sent purchases and reorders.
6. **Consistency pass:** cards `rounded-3xl` with `border-border-button-default` (Stock cards use `rounded-xl` today), one status-chip set, then dark mode, 375px and 100% zoom checks.

Sources for this section: official screenshots on [omnea.co](https://www.omnea.co/) (intake, request page, status page), [Zycus Merlin intake](https://media.zycus.com/wp-content/uploads/2026/11/17042930/how-it-works-screen-merlin-intake-2-request-captured.jpg), [Tonkean requester transparency](https://cdn.prod.website-files.com/63c62ed19dd93382b24b4825/654441b3aada5a5cfcd16cdf_4.%20Requester%20Transparency.png), [Ramp Procurement](https://ramp.com/procurement), [Vendr Ruth](https://www.vendr.com/ruth), [inFlow reorder stock](https://inflowinventory.com/support/cloud/is-there-a-way-to-reorder-items-that-are-low-in-stock) and [inFlow vendor suggestions](https://inflowinventory.com/support/cloud/can-inflow-suggest-items-to-reorder-from-a-vendor).

## Inboxes and supplier dashboards (added 30 Nov 2026)

**Multi-channel inbox.** Front, Missive, Trengo and HubSpot all converge on the same layout:
- **Three panes:** thread list · conversation · context sidebar. The sidebar is the record the thread belongs to (for HubSpot, the customer and their history). For Zeke, that means the supplier card plus the purchase the thread is about, with that purchase's next action.
- **One thread per person, every channel inside it.** Each message carries a small channel icon. The reply box has a **"Reply via Email / WhatsApp / SMS"** switch, and channel rules are shown, not hidden. Trengo treats a WhatsApp conversation as closed after its window, so Zeke should show "WhatsApp window closed · template only" right in the composer.
- **List rows say what's needed:** sender, the purchase, a one-line summary ("Quoted AED 16.20, 3 days"), a status chip (Needs reply · Quote in · Waiting), and the time. Filter by status first and channel second.
- Didero, the closest AI-procurement comparison, runs supplier follow-ups inside email and the ERP and logs every update to the record. That matches Zeke filing replies on the purchase thread.

**Supplier dashboard.** Scorecard practice (Ramp's guide, Ivalua, Infor, UiPath) is 5–10 KPIs, compared across suppliers and trended over time:
- **Directory as a table:** supplier · categories · on-time % · median reply time · orders this year · spend · preferred channel · status. Sortable, with "needs approval" pinned on top. Card grids hide the comparison.
- **The profile page** follows Zip's vendor 360: a header (name, contact, preferred channel, approved state), a KPI strip (on time, reply time, orders, spend), then Activity (every message and quote, by channel), Purchases, Notes and Documents.
- **Top and bottom performers** (Infor) on the dashboard: one small "Best on time / Slowest to reply" pair is enough for an SMB.

Sources: [Missive and Front compared](https://front.com/compare/front-vs-missive), [Trengo omnichannel inbox](https://trengo.com/products/omnichannel-inbox), [HubSpot shared inbox](https://www.hubspot.com/products/crm/conversations), [Didero coverage](https://techcrunch.com/?p=3092627), [Ramp supplier scorecard metrics](https://ramp.com/blog/supplier-scorecard-metrics), [Ivalua vendor scorecard](https://www.ivalua.com/blog/vendor-scorecard/), [Infor supplier performance](https://docs.infor.com/m3analytics/2023.x/en-us/maug_chemicals/zcf1555991721954.html), [Zip vendor management](https://zip.com/capabilities/vendor-management).
