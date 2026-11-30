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
