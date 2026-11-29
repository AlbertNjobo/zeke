# Orchestra-Style UI Overhaul Design

**Date:** 2026-11-29  
**Scope:** Visual & layout overhaul of Zeke’s Next.js buyer portal (`apps/web`) inspired by the Orchestra dashboard aesthetic, built cleanly on top of the existing BoardUI design system and tokens.

---

## 1. Intent & Why

Zeke’s backend, agent loop, approval gates, and live channels (Neon, Resend, WhatsApp, Twilio, Vercel Blob, Foursquare Places) are already built and verified. Upgrading the portal UI to an Orchestra-inspired control-room aesthetic elevates first-impression polish for the **Create AI Agents Championship** 2-minute demo video and 6-minute pitch without introducing backend risk or breaking any existing routes.

The reference aesthetic already shares Zeke’s exact color DNA — warm paper surfaces (`neutral-50` / `neutral-100`) paired with a crisp tangerine accent (`accent-500`) — so it layers naturally onto BoardUI’s semantic tokens and dark mode.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Replace the narrow `84px` icon rail with a **collapsible labeled sidebar** (`244px` expanded / `68px` collapsed) featuring soft warm-peach active pills, live review count badges, a grouped secondary section, and a company/spend-cap footer.
- Introduce Orchestra’s signature **double-shell `TrayCard`** (crisp white inner card with subtle warm or neutral border nested inside a soft warm-grey outer tray with a bottom footer strip) and roll it out across Home, Purchases, Suppliers, and Stock.
- Add structured **key-value stat rows** (`StatRow`), **status/review pills** (`ReviewBadge`, e.g. `"2 to Review"`), **channel icon chips** (`ChannelIcons` for Email / WhatsApp / Phone), and a consistent **page header + tangerine primary CTA** (`New Request`).
- Keep **every existing route, server action, and workflow intact** so zero demo flows break.

### Non-Goals
- No backend, agent tool, or database schema changes.
- No migration off BoardUI or `react-aria-components`.
- No new routes or route renames.

### Anti-Goals
- Do not break dark mode or introduce raw palette/hex classes in components (all colors must ride BoardUI semantic tokens).
- Do not hide Zeke’s character or human-in-the-loop approval gates — approvals (`Needs you`, `New supplier`, `Approve PO`) should be *more* scannable and unmistakable on video.

---

## 3. Constraints

- Must follow [AGENTS.md](file:///home/aj/Projects/zeke/AGENTS.md) BoardUI rules:
  - Semantic color tokens only (`bg-background-primary-default`, `bg-background-secondary-default`, `border-border-button-default`, `border-accent-200`, `text-text-primary`, `text-text-secondary`, `accent-*`, `state-success-*`).
  - Composite typography utilities only (`text-title-1-medium`, `text-title-3-semibold`, `text-headline-medium`, `text-body-regular`, `text-body-2-regular`, `text-caption-1-medium`, etc.).
  - `cx()` from `@/utils/cx`, icons from `@remixicon/react`, logical CSS properties (`ms`/`me`/`ps`/`pe`/`start`/`end`).
  - `ScrollFade` for any internal vertical scroll region.
- Must pass `npx tsc --noEmit`, `npx tsc -p apps/web/tsconfig.json --noEmit`, and `npm run build:web`.

---

## 4. Approaches Considered

1. **Option 1 — Full Orchestra Visual System on All Existing Routes *(Selected)***
   - Collapsible labeled sidebar + shared `TrayCard` / `StatRow` / `ReviewBadge` / `ChannelIcons` primitives rolled out consistently across all existing routes.
   - *Trade-off:* Lowest regression risk, zero broken URLs, cohesive look across every screen clicked in the demo video.
2. **Option 2 — Orchestra System + Consolidate into 5 Routes**
   - Same visual overhaul plus merging 10 routes into 5 top-level tabs.
   - *Trade-off:* Slightly airier top nav, but churns internal links and increases demo regression risk.
3. **Option 3 — Shell + Home + Suppliers Only**
   - Partial restyle leaving Inbox, Stock, Audit, and Threads untouched.
   - *Trade-off:* Faster, but leaves a visible visual seam when navigating between screens in the demo.

---

## 5. Design Specification

### 5.1 Shell & Collapsible Sidebar (`apps/web/components/zeke/app-rail.tsx` & `app-shell.tsx`)
- **Desktop (`md+`):** Sticky left sidebar (`bg-rail border-e border-separator-border`), `w-[244px]` expanded / `w-[68px]` collapsed, with smooth width transition and a collapse toggle button (`RiSideBarLine`) in the top header.
  - **Brand header:** `ZekeFace` (`size={32}`) + `"Zeke"` (`text-headline-semibold`) + collapse button.
  - **Primary nav (6 focused items):**
    - `Overview` (`/`)
    - `Purchases` (`/conversations`) — live attention count badge when `needsYouCount > 0` + quick `+` link to `/requests/new`
    - `Email` (`/inbox`)
    - `Suppliers` (`/suppliers`) — pending-approval count badge when `pendingSuppliers > 0`
    - `Stock` (`/stock`) — low-stock count when `lowStockCount > 0`
    - `Audit` (`/audit`)
  - **Active state:** Soft peach pill (`bg-accent-50 text-accent-700` with `border border-accent-200/60`) matching Orchestra’s active row.
  - **Secondary section (`Workspace` label + divider, hidden labels when collapsed):**
    - `Talk` (`/talk`)
    - `Chat Archive` (`/archive`)
    - `Appearance` (`/screen` — live preview + character settings, with dead buttons removed)
  - **Footer:** Company identity card showing `Oasis Clinics` and `AED 5,000 order cap` (with `RiShieldCheckLine` / initials badge) so the spend-cap guardrail is always subtly visible.

### 5.4 Language, UX & Accessibility Fixes (Bundled)
- **Consistent terminology:** Standardize on **Purchases** (active restocks & purchase requests) and **Zeke Chats** (free-form chats). Promote `New` to a clear **New Request** tangerine header CTA. Remove internal infra jargon (`"saved in Neon"`, `"zeke@[yourco].com"`).
- **Safe destructive & loading states:** Two-step confirmation on `Reset demo`, explicit `"Checking…"` / `"Sending…"` / `"Resetting…"` loading labels, actionable error messages.
- **Accessibility & Web Interface Guidelines:**
  - Skip-to-main-content link (`<a href="#main">`) + `id="main"` on `<main>`.
  - Proper `<h1>` on every page (including `/inbox`).
  - Visible `focus-within:ring-2 focus-within:ring-border-focus-ring` on `Composer` form.
  - Inline field-level validation + `name` / `autocomplete` + trailing `…` placeholders on `RequestForm`.
  - `tabular-nums` on all AED amounts, percentages, and timestamps.
  - Replace raw `<input>`/`<button>` in `/archive` with BoardUI components; remove dead buttons and fix logical `start-5` + non-index keys in `/screen`.
- **Mobile (`< md`):** Clean horizontally scrollable top bar preserving all nav links cleanly.
- **Main canvas:** `bg-background-full` with generous breathing room (`px-5 py-6 md:px-8`).

### 5.2 Shared Orchestra Primitives (`apps/web/components/zeke/orchestra.tsx`)
- **`TrayCard`:**
  - Outer shell: `rounded-3xl bg-background-secondary-default p-1.5`
  - Inner surface: `rounded-[20px] border bg-background-primary-default p-4.5` (`border-accent-200` when `attention` is true; `border-border-button-default` otherwise)
  - Optional `footer`: rendered inside the outer tray below the inner card (`flex items-center justify-between gap-3 px-3.5 py-2.5 text-body-2-regular text-text-secondary`), matching Orchestra’s `Scenarios: 6 | Active` strip.
- **`StatRow`:**
  - Hairline-separated key-value row (`flex items-center justify-between gap-3 border-t border-separator-border py-2 text-body-2-regular`), left label in `text-text-secondary`, right value in `font-mono text-text-primary` with optional status dot (`success` / `warning` / `neutral`).
- **`ReviewBadge`:**
  - `inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-2.5 py-0.5 text-caption-1-medium text-accent-700` with a `size-1.5 rounded-full bg-accent-500` dot (or `success` variant using `bg-state-success-base text-state-success-text`).
- **`ChannelIcons`:**
  - Compact row of `size-7` rounded-lg chips (`border border-border-button-default bg-background-primary-default text-foreground-icon-secondary`) displaying `RiMailLine`, `RiWhatsappLine`, and `RiPhoneLine` for the channels active on a purchase or supplier.
- **`AccentButton` / Tangerine CTA:**
  - Warm orange CTA styling (`bg-accent-500 text-text-white hover:bg-accent-600`) reserved strictly for the primary header action (`New Request`) so it echoes Orchestra’s `New Agent` button without competing with ordinary actions.

### 5.3 Screen-by-Screen Application
- **Home (`/`):**
  - Top bar: `Overview` title + `HomeActions` (Check stock / Reset demo) + tangerine `New Request` CTA.
  - Compact hero strip: ZekeFace + Dubai-time greeting + live status pill + full-width `Composer` prompt bar.
  - **Needs you** section: responsive 2–3 column grid of `TrayCard`s (`attention` peach border + `ReviewBadge` + `StatRow`s + inline approval buttons in the tray footer; `ProposalCard` updated to match).
  - **Active purchases** & **Stock watch / Spend cap** sections: `TrayCard` grid with `StatRow`s, `ChannelIcons`, progress bars, and direct links into threads.
- **Purchases / Conversations (`/conversations`):**
  - Header with `Purchases` title + tangerine `New Request` CTA.
  - Active restock threads rendered as a 2–3 column grid of `TrayCard`s showing status `ReviewBadge`, `StatRow`s (suppliers asked, quotes received, deadline, spend), `ChannelIcons`, and footer link.
  - Zeke chat sessions rendered cleanly in a matching tray container.
- **Suppliers (`/suppliers`):**
  - Header with `Suppliers` title + subtitle ("Email, WhatsApp & phone — no supplier login").
  - Pending new suppliers highlighted in `TrayCard`s with `attention` peach border, `ReviewBadge` (`"Needs approval"`), vetting note, source link, and `SupplierApproval` actions in the tray footer.
  - Approved suppliers rendered as a 3-column `TrayCard` grid with initials badge, contact/category description, `StatRow`s (`On time`, `Last contact`), `ChannelIcons`, and `"View history →"` in the tray footer.
- **Stock (`/stock`):**
  - Header with `Stock` title + low-stock `ReviewBadge` + `New Request` CTA.
  - 3-column `TrayCard` grid of tracked items: `StockBar`, `StatRow`s (`On hand`, `Reorder point`, `SKU`), and `Low stock` pill on items below reorder point.
- **Audit Log (`/audit`), Email Inbox (`/inbox`), Archive (`/archive`), New Request (`/requests/new`), Thread (`/conversations/[id]`), Talk (`/talk`), Screen (`/screen`):**
  - All inherit the new collapsible `AppSidebar`, aligned header typography, and `TrayCard` / warm-surface containers so navigation feels completely seamless.

---

## 6. Verification Plan

1. `npx tsc --noEmit` (root) — 0 errors.
2. `npx tsc -p apps/web/tsconfig.json --noEmit` — 0 errors.
3. `npm run build:web` — clean production build across all routes.
4. Visual sanity check of all key routes (`/`, `/conversations`, `/suppliers`, `/stock`, `/audit`, `/inbox`).
