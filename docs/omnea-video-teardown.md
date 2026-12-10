# Omnea demo video: teardown and what Zeke takes from it (10 Dec 2026)

Source: Omnea's "Agentic Operating System" demo (youtube.com/watch?v=yq1X4ZyOr20). The product appears from 0:38 to 1:52. It follows one request end to end: John from marketing asks for Monday.com in chat, agents prepare the request, and Devon from procurement gets an approval recommendation. This builds on [omnea-overhaul-plan.md](omnea-overhaul-plan.md), which was written from screenshots. Most of that plan's shell, Home and stepper have shipped.

The rule is the same as before: copy **structure, flow and behaviour**. Keep Zeke's name, character, tangerine accent and zinc look. Use none of Omnea's copy, logos or green.

---

## 1. What the video shows, screen by screen

### Home (0:38)
- **Greeting and composer:** a sparkle icon with "Good afternoon, John!", centred over one large composer ("Ask, search or request…" with an attach button and a send button).
- **Quick-start chips:** six chips in a 3×2 grid under the composer: Priorities, Find suppliers, New request, Price benchmarks, Insights, Policies.
- **Work list:** a tab strip lower down (Spotlight · My tasks · My RFPs · My requests · Mentions). Under it, a "High priority" list where each row has a title, a one-line reason and a red status pill (Delayed, Needs reply).
- **Sidebar:** grouped sections (Procurement, Risk management, Finance) and a solid "New request" button pinned to the bottom.

### Chat (0:42–1:08): the main thing they show
- **Layout:** chat takes the full page with a breadcrumb (`Home / Monday.com work management request`). The conversation is named after the request, not "Chat 12".
- **Message styling:**
  - User messages are small, tinted, right-aligned bubbles.
  - The assistant's replies have no bubble: plain left-aligned text in a readable column, with key names in bold.
- **Named progress lines:** while the agent works, one line with a spinner names the step: "Checking policy…", "Thinking…", "Extracting details…", "Populating request…". It never shows dots alone.
- **The first reply carries:**
  1. the relevant policy in two sentences (typical lead time, the threshold that triggers an RFP);
  2. a **comparison table**: the tools already owned against the requested one, with logos in the column headers and rows for status, best for, approval window, indicative cost and two need-specific rows;
  3. a **recommendation strip** under the table, with a sparkle icon and a coloured label ("AI recommendation: identified two existing suppliers that may meet this need, plus one market alternative");
  4. **action chips** under the message ("Submit request for Monday.com", "View software policy").
- **Action chips:** clicking a chip posts its text as the user's message. Chips that have been used fade.
- **Message controls:** each assistant message has copy, 👍 and 👎 under it.
- **Gathering what's needed:**
  - The agent asks for the business reason, quoting what's already owned ("Since we already use Asana and Jira, what's missing?").
  - It then asks for the quote: "attach the proposal; I'll extract scope, term and value."
- **Attachments:** the file appears as a removable chip in the composer, then as a file chip on the right side of the thread, followed by the progress line "Extracting details…".
- **Review card:** the agent shows a **review card** with labelled rows (supplier, supplier contact, category, department, estimated spend, justification) and one button: **Complete request**.

### Form handoff (1:08–1:14)
- **Draft page:** "New purchase request", marked **Draft**. A left step list (Supplier & Product · About you · Data & Security · AI review). A progress bar across the bottom with **Next**. "Auto-saved · Just now" in the corner.
- **Auto-fill banner:** "Auto-fill the form: pre-filled from your chat with the AI", collapsible, at the top.
- **Numbered sections:** "01: Supplier & Product".
- **Sources on every filled field:** a sparkle marks each auto-filled value, and the question carries a small **"N sources"** chip. Hovering the chip opens a popover with the file name (Monday Proposal.pdf), the exact value it supports and the page number.

### AI review before submitting (1:14–1:22)
- **Waiting state:** "Before you submit" shows a spinner, "Analyzing your request", and a sub-line that changes with each check ("Cross-checking form responses", "Validating data & security inputs").
- **Result:**
  - A **Summary** sentence ("You are requesting Monday.com for Project Management for Engineering, annual value $54,000").
  - **Key findings**, each with an icon and a one-line reason.
  - An amber **Suggested action** panel with bullet fixes and two buttons: **Accept update** or **Update answers**.
- **Flagged steps:** a dot appears on the left-nav step that has a problem (Data & Security).
- **After accepting:** the panel turns green with "Everything looks good: submit your request now."

### Submitted (1:22)
- **Confirmation card:** confetti, then "Request submitted!" with a card showing the supplier, estimated completion and current stage.
- **Updates:** "Receive request updates via" with Email / Slack / Teams / Google, then **View request**.

### Request record (1:25–1:30)
- **Header:** logo, title and ID (`OM-58`); **Est. completion: Mon, Oct 19** on the right. Tabs: Overview · My tasks (count) · Submissions · Documents · Risk management.
- **Summary column:** requested by, workflow, priority (bar icon), tags (Tier 1, Low risk), request lead, then supplier details and agreement details.
- **Working banner:** a full-width purple banner, "Agents are processing: intake to make an approval recommendation ›".
- **Workflow:** horizontal columns. Each column has a progress bar on top, and **parallel steps stack inside one column** (InfoSec agent, Trust centre agent, Price agent). Each step shows its name, owner (a person, or the AI with an avatar) and when it's due ("Due today", "Due in 4 days").
- **Comments:** an **Internal / External** switch.

### Agent progress (1:30–1:45)
- **My tasks checklist:** a left list of steps, each with a green check or an empty circle.
- **Working banner:** "AI is processing… · View progress".
- **Progress modal:** "Approval recommendation agents: 2 of 5 complete". Each agent card has:
  - a name and a status pill (**Complete** green, **Running** blue, **Queued** grey) plus a one-line job description;
  - **Context accessed** (request context, documents, security baseline, policy…);
  - **Tools used** (risk-tier classifier, trust-centre crawl, price benchmark…);
  - **Current activity**: a live line with a spinner ("Opening trust.monday.com…", "Pulling SLA, sub-processor list…");
  - **Finding** once done, with a check ("Security assessment: low risk, no escalation required").
- **Queued agents** show "Waiting for prior agents…".

### Approval recommendation (1:45–1:52)
- **Completion banner:** green, "AI completed pre-approval agent checks. Findings are attributed to each agent", with **View output**.
- **Summary card:** "Agent summary for manager approval". It shows skeleton bars and "Drafting findings and next steps…" while it loads.
- **Recommendation:** **Approve**, with "pre-checks complete, ready for manager sign-off".
- **Findings (5):** each has a bold headline, two lines of evidence and a **chip naming the agent that found it**.

---

## 2. The ideas underneath (why it feels good)

1. **Chat is the front door, and it ends in a real object.** The conversation produces a filled, cited request. It isn't a dead end.
2. **The agent shows its work in plain words:**
   - progress lines name the step;
   - agent cards list the context used, the tools and the live activity;
   - every finding names the agent that produced it.
3. **Every AI-filled value has a source you can open.** That's what lets a person trust and approve quickly.
4. **Checks happen before the human sees it.** The review step finds gaps and offers a one-click fix ("Accept update").
5. **One decision at a time, with the next step as a button.** Action chips in chat, and Approve on the summary.
6. **Time is always visible:** est. completion, a due date on each step, and the current stage.

---

## 3. Zeke today vs. Omnea

| Area | Zeke now (production, 10 Dec) | Gap |
|---|---|---|
| Home | Greeting, composer, 2 chips, three stat tiles, Tasks with Needs you / With Zeke / Done | Close. Chips should be a 3×2 grid driven by live state |
| Full-page chat `/s` | **Blank page** with a composer at the bottom | No greeting, no chips, no history. First impression is empty |
| Side chat panel | Purchase card with stepper, the decision as buttons, links, 2–3 suggestion chips | Good bones. Messages lack named progress lines, message actions and rich blocks |
| Progress while working | Generic loading | No "Checking stock… / Searching suppliers… / Reading Gulf Medical's quote…" |
| Quotes in chat | Text, or a link to the purchase | No comparison table, no recommendation strip |
| Attachments in chat | Inbound supplier PDFs are parsed (`parse_quote`) | The buyer can't drop a quote or spec into chat |
| Chat → request | Agent creates the request directly; `/requests/new` is a separate blank form | No prefilled form with **sources** on each field |
| Review before approving | `po-blockers`, placeholders, cap and deadline checks exist in code | Shown as scattered warnings, not one "Before you approve" panel with fixes |
| Purchase page | 5-step stepper with owners, decision cards, a facts column, an at-risk banner | No "Zeke is working: …" banner, no progress drawer, no attributed findings |
| After submitting | Lands on the purchase | No confirmation with est. completion, current stage or "Updates via Email/WhatsApp" |

---

## 4. What to build, in order (deadline 4 Jan 2027)

Every item reuses existing state and actions. Nothing here needs new agent capabilities except where noted.

### Step 1: Chat that shows its work (highest impact for judges)
- **Named progress lines.** Map each tool call to a sentence, shown with a spinner in place of the typing dots:

  | Tool | Progress line |
  |---|---|
  | `get_stock` | "Checking your stock…" |
  | `find_suppliers` | "Searching suppliers…" |
  | `parse_quote` | "Reading {supplier}'s quote…" |
  | `compare_quotes` | "Comparing {n} quotes…" |
  | `draft_po` | "Drafting the PO…" |

  The tool-to-label map lives in one file. Streaming tool events already reach the UI, so this needs no agent change.
- **Message styling:**
  - Zeke's replies drop the bubble and sit in a 640px column.
  - The buyer's messages are tinted right-aligned bubbles (`accent-50` surface, `accent-950` text).
  - Copy, 👍 and 👎 sit under each Zeke message. 👎 opens a "What was wrong?" box that is saved to the audit log, which feeds Step 5.
- **Action chips under replies.** Zeke ends each turn with 1–3 next steps ("Approve the shortlist", "Ask once more", "See the PO"). Tapping one sends it as the buyer's message, then the chips fade. Most of this is already in `conversation-parts.tsx`; it needs the fade and a consistent position.
- **Rich blocks via OpenUI**, so the agent can emit them:
  - **Quote comparison table:** suppliers as columns; rows for price per unit, total incl. VAT, delivery date (red when late), payment terms, past on-time rate, channel.
  - **"Zeke recommends" strip** under it: one sentence plus the reason ("Gulf Medical: on time, AED 312 cheaper, 30-day terms").
  - **Review card:** label/value rows and one primary button (Create purchase · Approve shortlist · Approve PO).
- **`/s` empty state:** the Home greeting, a composer, a 3×2 chip grid (Reorder low stock · Find a supplier · New purchase · Compare prices · What needs me? · Spending this month), and the 5 most recent chats below. Name each chat after its purchase ("Nitrile gloves (M)"), as Omnea's breadcrumb does.

### Step 2: "Before you approve" review
- One panel at the PO stage that runs Zeke's existing code checks:
  - over the cap;
  - late against the deadline;
  - placeholder address or contact;
  - supplier not yet approved;
  - quote flagged as low confidence;
  - price more than X% above the last price paid.
- **While running:** "Checking the PO…" with a sub-line for each check.
- **Result:** a Summary sentence, then **Findings**, each with an icon and a reason.
- **Fixes:** a **Suggested fix** panel offers the in-code action ("Cut to 52 to fit your cap", "Ask Fresh Pack for an earlier date") with **Accept** or **Change it**.
- **All clear:** the panel turns green with "Everything checks out: approve PO-0142."
- **Reuse:** `poBlockers`, `quoteMeetsDeadline`, `blockOptions` and `resolveBlock` already exist. This step is mostly presentation.

### Step 3: Attachments and sources
- **Paperclip in the chat composer.** The buyer drops a spec, a photo of an empty box or a supplier quote, and it goes through the existing `parse_quote` / blob storage. Progress line: "Reading the file…".
- **Sources on every figure.**
  - Each quote field Zeke records already comes from a message or PDF; store `source: {kind, messageId|file, page}` on the quote.
  - In the comparison table, review card and PO, a value shows a small "1 source" chip that opens a popover (supplier, channel, quoted line, time).
  - This is Zeke's version of Omnea's citation popover, and the most convincing trust feature for judges.
- **Chat → form handoff:** "Edit as a form" on the review card opens `/requests/new`, prefilled, with a "Filled from your chat with Zeke" banner and a sparkle on each prefilled field.

### Step 4: Zeke at work on the purchase page
- **Working banner** above the stepper when Zeke is busy, e.g. "Zeke is collecting quotes: 2 of 3 replied ›".
- **View progress drawer,** listing Zeke's specialist steps (Intake · Sourcing · Outreach & chasing · Quote reader · Award & PO). Each card shows:
  - a status pill (Done / Working / Waiting);
  - what it looked at (stock levels, approved suppliers, Gulf Medical's email);
  - what it used (supplier search, WhatsApp, quote reader);
  - a live line ("Waiting for Al Noor's reply since 09:12");
  - its finding.
  
  The data comes from the audit log and restock state that already exist.
- **Parallel lanes in the stepper.** Inside "Quote requests sent", one sub-row per supplier (✓ Gulf Medical: quoted · ○ Al Noor: chased once · ○ Fresh Pack: waiting), like Omnea's stacked parallel agents.
- **Attributed findings on the approval card.** Each line has a chip naming the step that produced it ("Quote reader", "Award").

### Step 5: Finishing touches
- **Confirmation after "Create purchase":** a card with the item, **est. completion** (deadline, or the latest supplier date) and the current stage, plus "Send me updates on: Email · WhatsApp", which writes `company.ownerNotify`.
- **Est. completion and next due date in the purchase header,** like Omnea's top-right date.
- **"Zeke remembers" (Omnea's context engine, SMB-sized).** A short list in Settings → Agents and on the review card. Examples: "You approved Gulf Medical 3 times", "You turned down late deliveries twice", "You usually order gloves in 200s". It is built from the audit log, and 👎 feedback adds to it.

---

## 5. Visual notes to carry over (in Zeke's tokens)

- **Neutral page, white cards, hairline borders, generous whitespace.** Omnea's density matches the zinc look Zeke already has. Keep `rounded-xl` cards and `shadow-card`.
- **Colour has jobs:**
  - one accent for primary actions (Zeke: tangerine);
  - a soft tint for AI-generated surfaces (Omnea uses lavender; Zeke could use `accent-50` with a sparkle icon);
  - green, amber and red only for status (Complete / Suggested fix / Delayed).
- **AI-made content is marked consistently.** The same sparkle icon goes on AI fills, recommendation strips, summaries and agent cards, so people learn "sparkle = Zeke did this, and you can check it".
- **Status pills** are small, rounded-md, with a coloured dot (Zeke's `ReviewBadge` already works this way).
- **Loading states are never blank:**
  - a spinner plus a named step;
  - skeleton bars plus "Drafting findings…";
  - "Waiting for prior steps…" for queued work.
- **Small type, strong hierarchy:**
  - section labels in uppercase caption (`text-caption-1-semibold`, tertiary);
  - values in body medium;
  - one headline per card.

---

## 6. Which is simpler? Omnea's flow, so we follow it

Omnea is a much bigger product than Zeke, but **its flow is simpler to use**:

- **One front door.** Everything starts in one composer, and the chat ends in one object (a cited request).
- **One decision per screen.** Chat ends in "Complete request". The review ends in "Submit". The approval ends in "Approve".
- **The record page explains itself.** It has a single banner saying what is happening and a "View progress" link for the detail.

Zeke has fewer features but **more places to act**: the Overview composer, the side panel chat, the full-page chat, the Purchases list, the purchase page with several stacked decision cards, the request form and the Inbox. The same purchase can be shown four ways. Simplify by following Omnea:

1. **Chat is the one front door.** The Home composer, "Ask Zeke" and `/s` are the same conversation. The form becomes "Edit as a form" from the chat's review card, not a separate entry point.
2. **One open decision at a time.** On the purchase page and in the chat card, show only the current decision. Others wait in a "2 more after this" line, which the chat card already has.
3. **The purchase page reads like Omnea's record.** It has a header with est. completion, one working banner, the stepper, then a Summary column. Messages, Documents and Activity go in tabs, not one long page.
4. **Same component everywhere.** Each block (comparison table, review card, decision card) renders identically in the side panel, full chat and purchase page (see §7).

## 7. Getting the full power of OpenUI in chat

### Where it stands
- `apps/web/lib/openui.tsx` re-exports the **generic** `openuiLibrary`. Zeke has no components of its own in it.
- **Only Insights** (`app/api/insights/route.ts`) sends OpenUI's prompt to the model.
- **The chat agent never gets it.** `agent/instructions.md` doesn't mention OpenUI, and the eve agent isn't given the library prompt. `OpenUIMessageText` renders a block only when the model writes one unprompted, which the free model almost never does. Chat today is plain Markdown.
- Production has no `THESYS_API_KEY`, so chat runs on the free `tencent/hy4-flash`, without the OpenUI Gateway's validation.

### The plan

**1. A Zeke component library** (`apps/web/lib/openui.tsx`), defined with `defineComponent` and built from BoardUI parts so it matches the app. OpenUI's built-ins are used where they fit:

| Zeke block | Purpose | Built on |
|---|---|---|
| `QuoteCompare` | Suppliers as columns: unit price, total incl. VAT, delivery date (late in red), terms, on-time rate, source chips | `Table`/`ScrollableTable` + our cells |
| `Recommendation` | The sparkle strip: pick + one-line reason | `Callout` styled as an AI surface |
| `ReviewCard` | Label/value rows + one primary action (Create purchase, Approve shortlist, Approve PO) | Our `Card` + `Button` |
| `Decision` | A question with 2–3 answers (Leave them out / Ask once more) | `OptionCards` |
| `PurchaseProgress` | The 5-step stepper for one purchase | Our `workflow-stepper` |
| `StockLevels` | Low items with bars and "Reorder" | Our `stock-bar` |
| `SupplierList` | Found suppliers: approved / new, channel, past record | `EntityList` |
| `POPreview` | The PO as the supplier will see it (the same data as the email template) | Our card |
| `FollowUps` | The 1–3 action chips under a reply | `FollowUpBlock` |
| `Sources` | "1 source" chip and popover (supplier, channel, quoted line, time) | `Citation` / `Sources` |
| `Spend` | Spend by month or supplier | `BarChart` / `MiniLineChart` |
| Progress lines | "Searching suppliers…" while tools run | `ToolCallTimeline` / `BehindTheScenes` with our `ToolLabelsProvider` labels |

**2. Components take ids, not numbers.** The model writes `QuoteCompare(restock="gloves")`, and the component reads real quotes from state. If the model passed prices itself, it could get them wrong. With ids, it can only choose which real data to show. This follows the existing rule "never invent suppliers, quotes, stock counts or POs".

**3. Buttons do the real action, through the same code gates.**
- An approve button in a block calls the existing server action (`approveShortlist`, `approvePo`, `resolveBlock`, …), with the cap, deadline and blocker checks it already runs.
- It does **not** send "User clicked approve" back to the model.
- Only questions and follow-ups use `ContinueConversation`.
- The model can therefore show an Approve button, but only a human click approves, and only when the code allows it.

**4. Tell the chat agent about the library.**
- Generate the library prompt (`npm run generate:openui`) and add it to the eve agent's instructions, with rules for when to use each block:
  - quotes in → `QuoteCompare` + `Recommendation`;
  - a decision → `Decision`;
  - request ready → `ReviewCard`;
  - always end with `FollowUps`.
- The insights route keeps its own prompt.

**5. Use a model that can write it.** The free model fails at structured output. For judging, set `THESYS_API_KEY` (the Gateway validates OpenUI as it streams) or route chat to a stronger paid model. Keep the plain-Markdown fallback when a block fails to parse.

**6. One renderer everywhere.** The side panel, `/s` and the purchase page all render through `OpenUIMessageText` with the Zeke library. The purchase page's own cards become the same components, so chat and page can't drift apart.

### Order
1. Library with `QuoteCompare`, `Recommendation`, `ReviewCard`, `Decision` and `FollowUps`; ids-only props; buttons wired to server actions.
2. Agent prompt and model switch; progress-line labels via `ToolLabelsProvider`.
3. `Sources`, `POPreview`, `StockLevels`, `SupplierList`, `Spend`.
4. Replace the purchase page's hand-built cards with the same components.

## 8. Second video: "Agentic sourcing: AI agents run RFPs end to end" (Omnea aOS, 2:56)

Source: https://www.youtube.com/watch?v=vMkzm852NyU. Paul Mumford (Product Director) shows a team of specialist agents running a sourcing event from brief to award. It is the same job Zeke does (ask suppliers, compare, recommend, award), sized for enterprises. What we take, and what we leave:

**Screens shown**
- **0:50 Creating RFx.** A setup checklist (Suppliers: "add at least two", Forms, Deadlines optional) with **Launch RFx** disabled until it is complete. Above it, a purple strip: "Omnea AI is preparing your sourcing event setup: discovering suppliers, generating questionnaires…" with **View progress**.
- **0:57 Agent drawer.** One card per specialist: Requirements Analysis (Running), Supplier Discovery, Questionnaire Builder, Evaluation Strategy (Queued). The running card lists *Context accessed* (intake form, policy store, calendar), *Tools used*, *Current activity* ("Inferring timeline from campaign launch date…") and *Current findings* (event type, estimated spend, recommended strategy).
- **1:10 Results breakdown.** A card per supplier with an AI score and a confidence bar, then a heatmap of scores by section (green to amber).
- **1:25 Request overview.** "Action needed: RFP responses due on Oct 26" banner, a horizontal workflow (Intake, RFP, Notify, Confirm award) with an owner per step, and Internal/External comments.
- **1:30 Recommended suppliers.** A table with rating, estimated price and a plain-English note per supplier; one row carries a yellow warning, "Recently failed InfoSec check, flagged for review".
- **1:34 Settings.** Supporting documents, and deadlines for supplier questions, submissions and scoring.
- **1:51 Launch modal.** The invitation message is shown and editable, with the list of suppliers it goes to, before **Launch RFx**.
- **1:57 Per-requirement scoring.** Each requirement has the suppliers side by side: the supplier's own words quoted, a 0–5 score picked by the human, "AI suggests (4)" with a confidence mark, and a side panel explaining why the score is high confidence.
- **2:04 Award modal.** The award email is drafted and editable before **Award & send**.

**What Zeke should take (small, high value)**
1. **Show the work as named steps with findings, not a spinner.** The drawer's anatomy (what it read, what it is doing, what it found so far) is the clearest "agent at work" UI we have seen. Zeke has the data in its tool calls and audit log; this is step 4 of §4 with a concrete layout: Understand request → Find suppliers → Ask for quotes → Compare → Recommend, each with status, one live line and findings.
2. **Evidence beside every number.** In quote comparison, quote the supplier's own words next to price, delivery date and terms, mark Zeke's pick per row, and let the buyer override. This is the trust move in the video, and it fits §7's "props are ids only" rule because the words come from the stored reply.
3. **Warnings inline on the supplier row.** "Delivered late last time", "Over your AED 5,000 cap", "No reply to the last two requests", in the shortlist and comparison, the way Omnea flags the failed InfoSec check.
4. **Show the message before it goes.** Zeke already asks for approval; show the actual quote request or PO email (editable) and the recipient list in the approval card, as Omnea's launch and award modals do. Optionally offer "Tell the others" with a short thank-you to suppliers who lost.
5. **A due-date banner on the purchase.** "Quotes due Thu 12 Dec" at the top of the purchase while Zeke waits, with the expected finish date in the header.

**What to leave out:** questionnaires and forms, weighted section scoring, confidence percentages, multi-owner workflows and internal/external comment threads. They suit a procurement team running a $125k RFP, not a clinic manager buying sanitiser. One buyer, one approval, plain words: §6 still holds.

## 9. Third video: "Price Intelligence | Omnea x Tropic" (4:04)

Source: https://www.youtube.com/watch?v=8dpGVLiTS1c. Josh (senior PM) explains it around one question: *are we getting a fair price?* The vendor knows what everyone else paid and the buyer doesn't. Benchmark tools sit in a separate app, so people rarely open them, and finding out you overpaid doesn't make anyone renegotiate.

**Screens shown**
- **0:55 Workflow builder.** A "Price Intelligence" block that auto-completes instantly on every request, using the quote from the intake form. A "Renegotiate Contract" task follows it, but only on the "High savings potential" branch, so the team spends time only where there is money to save.
- **1:20 Price Intelligence panel** on the request (Jira, $175 per licence per year). The quote file is linked. A red-to-green bar has a "Market median" marker and a black "Your price" marker. It shows "$28 above market median ($147)", a "Savings opportunity: High" tag, and a red **Renegotiate** verdict with one sentence of reasoning and the saving ("about $21,084 a year"). The data source is credited.
- **2:05 Below it, collapsible:** *Market insights*, a *Negotiation playbook* (target price, volume, price protection, timing, terms) ending in "What would you like to do next? **Draft supplier email** · **Generate call notes**", and *Key competitors* as alternatives. Reject and Approve buttons sit at the bottom.
- **2:55 Chat.** "Is this a good renewal quote for Gong?" plus the quote file gives a benchmark straight away, before any request exists.

**What Zeke should take**
Zeke has no market benchmark data, but it has something just as useful for an SMB: **its own history**. That means past POs, past quotes for the same item, and every quote in the current round.
1. **A price check on every quote, run automatically.** For each item, compare the quoted unit price with what the business last paid, its usual range and the other quotes in this round. Show one bar with "Usual" and "This quote" markers and a verdict in plain words: *Good price*, *Normal*, or *High: AED 3.20 above what you paid last time (AED 18.50 in October)*. Put it in the quote comparison and the review card. It needs no new data source, only `orders` and `quotes` from state.
2. **Act only when it matters.** If a quote is more than about 10% above the usual price (or the cheapest current quote), Zeke suggests one action: *Ask for a better price*. It drafts a short, polite email or WhatsApp reply that cites the last price paid, and sends it only after the buyer approves, the same gate as every other message. Below that threshold, Zeke says nothing.
3. **Alternatives next to the verdict.** When a price is high, show the other suppliers who quoted, or who carry the item, as one tap to "Ask them too".
4. **Ask in chat.** "Is AED 22 a good price for nitrile gloves?" gets the same check from history, with an OpenUI block (the bar plus the verdict).

**Leave out:** market insight essays, multi-section negotiation playbooks, and call notes. One verdict, one number, one suggested action is enough for a clinic manager.

**Where it fits in §4:** after step 2 (Before-you-approve panel). The price check becomes one row of that panel.
