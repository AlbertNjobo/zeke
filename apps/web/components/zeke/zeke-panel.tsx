"use client";

import {
  RiAddLine,
  RiArrowDownSLine,
  RiCloseLine,
  RiExpandDiagonalLine,
  RiHistoryLine,
  RiMicLine,
  RiSparkling2Line,
} from "@remixicon/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { getZekeIdentity } from "@/app/actions";
import { AgentChat } from "@/app/_components/agent-chat";
import { Button } from "@/components/base/buttons/button";
import { channelIcon } from "@/components/zeke/channel";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { LivePurchaseCard } from "@/components/zeke/live-purchase-card";
import { ZekeIdentityCard } from "@/components/zeke/zeke-identity";
import type { ZekeIdentity } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/**
 * Zeke beside every page, after Shopify's Sidekick: one conversation that stays open while the owner
 * moves around the app, knows which page they're on, and is where Zeke's work and approvals show up.
 * Lives in the root layout so client navigation never remounts it.
 */

const SESSION_KEY = "zeke:panel-session";
const OPEN_KEY = "zeke:panel-open";

interface PanelContext {
  open: boolean;
  toggle: () => void;
  show: (prompt?: string) => void;
  close: () => void;
}

const Ctx = createContext<PanelContext | null>(null);

export function useZekePanel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useZekePanel needs ZekePanelProvider");
  return ctx;
}

/** Suggestions that fit the page the owner is on. Each is sent as a first message. */
function suggestionsFor(pathname: string): { label: string; prompt: string }[] {
  const purchase = pathname.match(/^\/conversations\/([^/]+)/)?.[1];
  if (purchase) {
    return [
      { label: "Where does this purchase stand?", prompt: `Where does purchase ${purchase} stand, and what's next?` },
      { label: "Why these suppliers?", prompt: `Why are these suppliers on the list for purchase ${purchase}?` },
    ];
  }
  if (pathname.startsWith("/stock")) {
    return [
      { label: "What's running low?", prompt: "Check stock and tell me what's running low." },
      { label: "Add a stock item", prompt: "Add a stock item: " },
    ];
  }
  if (pathname.startsWith("/suppliers")) {
    return [
      { label: "Find a new supplier", prompt: "Find a new supplier for " },
      { label: "Who's been slowest to reply?", prompt: "Which suppliers have been slowest to reply lately?" },
    ];
  }
  if (pathname.startsWith("/inbox")) {
    return [{ label: "What needs a reply?", prompt: "Which supplier messages need my reply?" }];
  }
  return [
    { label: "Buy something", prompt: "I need to buy " },
    { label: "What needs me today?", prompt: "What needs my decision today?" },
    { label: "Reorder low stock", prompt: "Reorder whatever is running low." },
  ];
}

function pageLabel(pathname: string) {
  if (pathname.startsWith("/conversations/")) return "this purchase";
  if (pathname.startsWith("/conversations")) return "Purchases";
  if (pathname.startsWith("/stock")) return "Stock";
  if (pathname.startsWith("/suppliers")) return "Suppliers";
  if (pathname.startsWith("/inbox")) return "Inbox";
  if (pathname.startsWith("/settings")) return "Settings";
  return "Overview";
}

export function ZekePanelProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [sessionId, setSessionId] = useState<string>();
  // The session the chat resumes when it mounts. Set on load and on "New chat" only: updating it when a
  // new session starts would remount the chat mid-reply.
  const [resumeId, setResumeId] = useState<string>();
  // A new key remounts the chat: for "New chat", or to send a suggestion as the first message.
  const [chatKey, setChatKey] = useState(0);
  const [firstPrompt, setFirstPrompt] = useState<string>();
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const stored = localStorage.getItem(SESSION_KEY) ?? undefined;
    setSessionId(stored);
    setResumeId(stored);
    setOpen(localStorage.getItem(OPEN_KEY) === "1");
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) localStorage.setItem(OPEN_KEY, open ? "1" : "0");
  }, [open, hydrated]);

  const startNew = useCallback((prompt?: string) => {
    localStorage.removeItem(SESSION_KEY);
    setSessionId(undefined);
    setResumeId(undefined);
    setFirstPrompt(prompt);
    setChatKey((k) => k + 1);
  }, []);

  const show = useCallback(
    (prompt?: string) => {
      setOpen(true);
      if (prompt) startNew(prompt);
    },
    [startNew],
  );

  const value = useMemo<PanelContext>(() => ({ open, toggle: () => setOpen((o) => !o), show, close: () => setOpen(false) }), [open, show]);

  // ⌘J / Ctrl+J toggles Zeke from anywhere, like Sidekick.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // The full chat page is already Zeke; the panel would only duplicate it.
  const onChatPage = pathname === "/s" || pathname.startsWith("/s/");
  const showPanel = open && hydrated && !onChatPage;
  const suggestions = suggestionsFor(pathname);
  const purchaseId = pathname.match(/^\/conversations\/([^/?#]+)/)?.[1];

  return (
    <Ctx.Provider value={value}>
      <div className="flex min-h-dvh">
        <div className="min-w-0 flex-1">{children}</div>
        {showPanel ? (
          <aside
            aria-label="Zeke"
            className="fixed inset-0 z-50 flex flex-col bg-background-primary-default md:sticky md:inset-auto md:top-0 md:z-30 md:h-dvh md:w-[420px] md:shrink-0 md:border-s md:border-separator-border"
          >
            <header className="flex shrink-0 items-center gap-2 border-b border-separator-border px-3 py-2.5">
              <ZekeFace state="idle" size={26} decorative />
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="text-body-semibold text-text-primary" translate="no">
                  Zeke
                </span>
                <span className="truncate text-caption-1-regular text-text-tertiary">On {pageLabel(pathname)}</span>
              </div>
              <Button size="small" variant="ghost" iconOnly leadingIcon={RiAddLine} aria-label="New chat" onClick={() => startNew()} />
              <Link
                href="/archive"
                aria-label="Chat history"
                title="Chat history"
                className="flex size-8 items-center justify-center rounded-md text-foreground-icon-secondary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <RiHistoryLine className="size-4" aria-hidden />
              </Link>
              <Link
                href="/talk"
                aria-label="Talk to Zeke"
                title="Talk to Zeke"
                className="flex size-8 items-center justify-center rounded-md text-foreground-icon-secondary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <RiMicLine className="size-4" aria-hidden />
              </Link>
              {sessionId ? (
                <Link
                  href={`/s/${sessionId}`}
                  aria-label="Open full screen"
                  title="Open full screen"
                  className="flex size-8 items-center justify-center rounded-md text-foreground-icon-secondary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                >
                  <RiExpandDiagonalLine className="size-4" aria-hidden />
                </Link>
              ) : null}
              <Button size="small" variant="ghost" iconOnly leadingIcon={RiCloseLine} aria-label="Close Zeke" onClick={() => setOpen(false)} />
            </header>
            <ZekeContacts />
            {purchaseId ? <PinnedPurchase key={purchaseId} restockId={purchaseId} /> : null}
            <div className="min-h-0 flex-1">
              <AgentChat
                key={chatKey}
                embedded
                sessionId={resumeId}
                initialPrompt={firstPrompt}
                onSessionStarted={(id) => {
                  localStorage.setItem(SESSION_KEY, id);
                  setFirstPrompt(undefined);
                  setSessionId(id);
                }}
                emptyState={
                  <div className="flex flex-col gap-3">
                    <p className="text-headline-medium text-text-primary">What do you need?</p>
                    <p className="text-body-2-regular text-text-secondary">
                      Zeke can buy, reorder, find suppliers and answer questions. Nothing goes to a supplier without your yes.
                    </p>
                    <div className="flex flex-col gap-1.5">
                      {suggestions.map((s) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => startNew(s.prompt)}
                          className="flex items-center gap-2 rounded-lg border border-border-button-default px-3 py-2 text-start text-body-2-medium text-text-primary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
                        >
                          <RiSparkling2Line className="size-4 shrink-0 text-accent-600" aria-hidden />
                          {s.label}
                        </button>
                      ))}
                    </div>
                  </div>
                }
              />
            </div>
          </aside>
        ) : null}
      </div>
    </Ctx.Provider>
  );
}

/** The Ask Zeke button for page headers and the top bar. */
export function AskZekeButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  // Outside the provider (error and not-found boundaries) there's no panel to open: render nothing.
  const ctx = useContext(Ctx);
  if (!ctx) return null;
  const { open, toggle } = ctx;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={open}
      aria-keyshortcuts="Meta+J Control+J"
      className={cx(
        "inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border px-2.5 text-body-2-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-border-focus-ring",
        open
          ? "border-accent-300 bg-background-secondary-default text-text-primary"
          : "border-border-button-default bg-background-primary-default text-text-primary hover:bg-background-secondary-hover",
        className,
      )}
    >
      <RiSparkling2Line className="size-4 text-accent-600" aria-hidden />
      {compact ? <span className="sr-only">Ask Zeke</span> : <span>Ask Zeke</span>}
      {compact ? null : <kbd className="hidden rounded bg-background-secondary-default px-1 font-mono text-caption-2-medium text-text-secondary lg:inline">⌘J</kbd>}
    </button>
  );
}

/** Zeke's email, WhatsApp and phone, one tap from the chat: what suppliers see Zeke as. */
function ZekeContacts() {
  const [identity, setIdentity] = useState<ZekeIdentity[]>();
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    void getZekeIdentity().then(setIdentity).catch(() => setIdentity([]));
  }, []);
  if (!identity?.length) return null;
  const live = identity.filter((i) => i.live).length;
  return (
    <div className="shrink-0 border-b border-separator-border px-3">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded((e) => !e)}
        className="flex w-full items-center gap-2 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <span className="flex items-center gap-1 text-foreground-icon-tertiary">
          {identity.map((i) => {
            const Icon = channelIcon[i.channel];
            return <Icon key={i.channel} className={cx("size-3.5", i.live ? "text-state-success-mark" : "")} aria-hidden />;
          })}
        </span>
        <span className="flex-1 text-caption-1-medium text-text-secondary">
          Zeke&apos;s contacts · {live} of {identity.length} live
        </span>
        <RiArrowDownSLine className={cx("size-4 text-foreground-icon-tertiary transition-transform", expanded && "rotate-180")} aria-hidden />
      </button>
      {expanded ? (
        <div className="pb-2">
          <ZekeIdentityCard identity={identity} compact />
          <Link href="/settings/zeke" className="text-caption-1-medium text-accent-700 hover:underline">
            Manage in Settings
          </Link>
        </div>
      ) : null}
    </div>
  );
}

/** On a purchase page, that purchase's live card sits above the chat, collapsible. */
function PinnedPurchase({ restockId }: { restockId: string }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="shrink-0 border-b border-separator-border">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 px-3 py-2 text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <span className="flex-1 text-caption-1-medium text-text-secondary">This purchase</span>
        <RiArrowDownSLine className={cx("size-4 text-foreground-icon-tertiary transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? (
        <div className="max-h-[45dvh] overflow-y-auto px-3 pb-3">
          <LivePurchaseCard restockId={restockId} />
        </div>
      ) : null}
    </div>
  );
}
