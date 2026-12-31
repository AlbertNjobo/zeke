"use client";

import {
  RiAddLine,
  RiArrowDownSLine,
  RiArrowLeftLine,
  RiCloseLine,
  RiExpandDiagonalLine,
  RiHistoryLine,
  RiMicLine,
  RiSparkling2Line,
} from "@remixicon/react";
import { AnimatePresence,motion,useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  useSyncExternalStore,
} from "react";
import { getZekeIdentity } from "@/app/actions";
import { Button } from "@/components/base/buttons/button";
import { SearchField } from "@/components/base/search-field/search-field";
import { SkeletonText } from "@/components/base/skeleton/skeleton";
import { useDirection } from "@/components/foundations/direction/direction";
import { ScrollFade,useScrollFade } from "@/components/foundations/scroll-fade/scroll-fade";
import { channelIcon } from "@/components/zeke/channel";
import { AnimatedCollapse,EASE_OUT,INSTANT } from "@/components/zeke/motion-primitives";
import { ZekeMetalButton } from "@/components/zeke/libraries-fx";
import { ZekeFace } from "@/components/zeke/zeke-face";
import { ZekeIdentityCard } from "@/components/zeke/zeke-identity";
import { shortTime,type ZekeIdentity } from "@/lib/zeke/views";
import { cx } from "@/utils/cx";

/**
 * Zeke beside every page, after Shopify's Sidekick: one conversation that stays open while the owner
 * moves around the app, knows which page they're on, and is where Zeke's work and approvals show up.
 * Lives in the root layout so client navigation never remounts it.
 */

const SESSION_KEY = "zeke:panel-session";
const OPEN_KEY = "zeke:panel-open";
const BESIDE_KEY = "zeke:purchase-chat";

// The chat (Streamdown, OpenUI, tool renderers) is the heaviest code in the app and only shows when the
// panel opens, so it downloads then, or earlier when the owner hovers or focuses Ask Zeke.
const loadAgentChat = () => import("@/app/_components/agent-chat").then((m) => m.AgentChat);
const AgentChat = dynamic(loadAgentChat, { ssr: false, loading: ChatFallback });

function preloadAgentChat() {
  void loadAgentChat();
}

function ChatFallback() {
  return (
    <div aria-busy="true" aria-label="Loading chat" className="flex flex-col gap-4 p-4">
      <SkeletonText lines={2} lineClassName="h-4" className="w-2/3" />
      <SkeletonText lines={3} />
    </div>
  );
}

/** The chat that belongs to one purchase, registered by its page. */
interface PurchaseChatInfo {
  id: string;
  title: string;
  /** The conversation it was asked for in; a purchase Zeke started has none of its own. */
  sessionId?: string;
}

interface PanelContext {
  open: boolean;
  toggle: () => void;
  show: (prompt?: string) => void;
  /** Opens on the list of past chats. */
  showPast: () => void;
  close: () => void;
  dockSession: (sessionId: string) => void;
  dockCurrentChatSession: (fallbackSessionId?: string) => void;
  /** On a purchase page the chat sits beside the record; this says whether it is showing there. */
  beside: boolean;
  setPurchase: (info: PurchaseChatInfo | undefined) => void;
}

const Ctx = createContext<PanelContext | null>(null);

export function useZekePanel() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useZekePanel needs ZekePanelProvider");
  return ctx;
}

export function useOptionalZekePanel() {
  return useContext(Ctx);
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
  return [
    { label: "Buy something", prompt: "I need to buy " },
    { label: "What needs me today?", prompt: "What needs my decision today?" },
    { label: "Reorder low stock", prompt: "Reorder whatever is running low." },
  ];
}

/** Below `md` the panel is full screen. */
const PHONE = "(max-width: 767px)";

function coversPage() {
  return window.matchMedia(PHONE).matches;
}

function pageLabel(pathname: string) {
  if (pathname.startsWith("/conversations/")) return "this purchase";
  if (pathname.startsWith("/conversations")) return "Purchases";
  if (pathname.startsWith("/stock")) return "Stock";
  if (pathname.startsWith("/suppliers")) return "Suppliers";
  if (pathname.startsWith("/settings")) return "Settings";
  return "Today";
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
  const [showHistory, setShowHistory] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [purchase, setPurchase] = useState<PurchaseChatInfo>();
  const [besideHidden, setBesideHidden] = useState(false);
  const wide = useWide();
  const purchaseId = pathname.match(/^\/conversations\/([^/]+)/)?.[1];
  // The chat is part of the purchase page itself on a wide screen, and a sheet over it on a narrow one.
  const beside = Boolean(purchaseId) && wide;

  useEffect(() => {
    const stored = localStorage.getItem(SESSION_KEY) ?? undefined;
    setSessionId(stored);
    setResumeId(stored);
    // On a phone the panel covers the page, so it never reopens by itself.
    setOpen(localStorage.getItem(OPEN_KEY) === "1" && !coversPage());
    setBesideHidden(localStorage.getItem(BESIDE_KEY) === "0");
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
    setShowHistory(false);
    setChatKey((k) => k + 1);
  }, []);

  const openSession = useCallback((id: string) => {
    localStorage.setItem(SESSION_KEY, id);
    setSessionId(id);
    setResumeId(id);
    setFirstPrompt(undefined);
    setShowHistory(false);
    setChatKey((k) => k + 1);
  }, []);

  const dockSession = useCallback(
    (id: string) => {
      if (!id) return;
      localStorage.setItem(SESSION_KEY, id);
      setSessionId(id);
      setFirstPrompt(undefined);
      setShowHistory(false);
      // Keep the side panel closed when handing off to a dedicated purchase record so the screen
      // stays uncluttered; clicking "Ask Zeke" reopens this saved chat session anytime.
      setOpen(false);
      if (resumeId !== id) {
        setResumeId(id);
        setChatKey((k) => k + 1);
      }
    },
    [resumeId],
  );

  const dockCurrentChatSession = useCallback(
    (fallbackSessionId?: string) => {
      let id = fallbackSessionId?.trim();
      if (!id && typeof window !== "undefined") {
        const match = window.location.pathname.match(/^\/s\/([^/?#]+)/);
        if (match?.[1]) {
          try {
            id = decodeURIComponent(match[1]);
          } catch {
            id = match[1];
          }
        }
      }
      if (id) dockSession(id);
    },
    [dockSession],
  );

  const show = useCallback(
    (prompt?: string) => {
      setOpen(true);
      if (prompt) startNew(prompt);
    },
    [startNew],
  );

  const toggle = useCallback(() => {
    if (!beside) return setOpen((o) => !o);
    setBesideHidden((hidden) => {
      localStorage.setItem(BESIDE_KEY, hidden ? "1" : "0");
      return !hidden;
    });
  }, [beside]);

  const value = useMemo<PanelContext>(
    () => ({
      open: beside ? !besideHidden : open,
      beside: beside && !besideHidden,
      setPurchase,
      toggle,
      show,
      showPast: () => {
        setShowHistory(true);
        setOpen(true);
      },
      close: () => setOpen(false),
      dockSession,
      dockCurrentChatSession,
    }),
    [open, beside, besideHidden, toggle, show, dockSession, dockCurrentChatSession],
  );

  // ⌘J / Ctrl+J toggles Zeke from anywhere, like Sidekick.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        toggle();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [toggle]);

  // Opening moves focus into the panel (so Escape closes it); closing hands it back to the opener.
  const panelRef = useRef<HTMLElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const wasOpen = useRef<boolean | undefined>(undefined);
  useEffect(() => {
    if (!hydrated || wasOpen.current === open) return;
    const first = wasOpen.current === undefined;
    wasOpen.current = open;
    if (first) return;
    const active = document.activeElement as HTMLElement | null;
    if (open) {
      openerRef.current = active;
      panelRef.current?.focus({ preventScroll: true });
      return;
    }
    if (!active || active === document.body || panelRef.current?.contains(active)) {
      openerRef.current?.focus({ preventScroll: true });
    }
    // A chat started in this panel comes back when it reopens, instead of an empty one.
    if (sessionId && sessionId !== resumeId) {
      setResumeId(sessionId);
      setChatKey((k) => k + 1);
    }
  }, [open, hydrated, sessionId, resumeId]);

  // On a phone, following a link from the panel shows the page it leads to.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current === pathname) return;
    lastPath.current = pathname;
    if (coversPage()) setOpen(false);
  }, [pathname]);

  // The full chat page is already Zeke; the panel would only duplicate it.
  const onChatPage = pathname === "/s" || pathname.startsWith("/s/");
  const showPanel = open && hydrated && !onChatPage && !beside;
  const suggestions = suggestionsFor(pathname);

  // Full screen on a phone: the page behind must not scroll with it.
  useEffect(() => {
    if (!showPanel) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    // Turning the phone can make the panel a side column, which must let the page scroll again.
    const phone = window.matchMedia(PHONE);
    const apply = () => {
      root.style.overflow = phone.matches ? "hidden" : before;
    };
    apply();
    phone.addEventListener("change", apply);
    return () => {
      phone.removeEventListener("change", apply);
      root.style.overflow = before;
    };
  }, [showPanel]);

  const reduced = useReducedMotion();
  const direction = useDirection();
  // Slide in from the inline-end edge: the panel sits on the right in LTR and on the left in RTL.
  const offset = direction === "rtl" ? -16 : 16;
  // Only transform and opacity animate; the layout width changes once on mount and once after exit.
  const panelMotion = reduced
    ? { initial: false as const, animate: { opacity: 1, x: 0 }, exit: { opacity: 0 }, transition: INSTANT }
    : {
        initial: { opacity: 0, x: offset },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: offset },
        transition: { duration: 0.2, ease: EASE_OUT },
      };

  return (
    <Ctx.Provider value={value}>
      <div className="flex min-h-dvh" data-purchase-chat={besideHidden ? "hidden" : "shown"}>
        <div className="min-w-0 flex-1">{children}</div>
        {/* Rendered on the server too, so the record never shifts when the chat arrives. */}
        {purchaseId && !besideHidden ? (
          <aside
            aria-label="Chat about this purchase"
            className="fixed inset-y-0 start-(--rail-width) z-20 hidden w-95 flex-col border-e border-separator-border bg-background-primary-default xl:flex"
          >
            {beside && purchase?.id === purchaseId ? <PurchaseChat key={purchaseId} purchase={purchase} onHide={toggle} /> : <ChatFallback />}
          </aside>
        ) : null}
        <AnimatePresence>{showPanel ? (
          <motion.aside
            key="zeke-panel"
            ref={panelRef}
            tabIndex={-1}
            aria-label="Zeke"
            {...panelMotion}
            onKeyDown={(event) => {
              if (event.key === "Escape" && !event.defaultPrevented) setOpen(false);
            }}
            className="fixed inset-0 z-50 flex flex-col bg-background-primary-default outline-none md:sticky md:inset-auto md:top-0 md:max-lg:z-50 lg:z-30 md:h-dvh md:w-105 md:shrink-0 md:border-s md:border-separator-border"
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
              <Button
                size="small"
                variant={showHistory ? "secondary" : "ghost"}
                iconOnly
                leadingIcon={RiHistoryLine}
                aria-label="Chat history"
                aria-pressed={showHistory}
                onClick={() => setShowHistory((h) => !h)}
              />
              <Link
                href="/talk"
                aria-label="Talk to Zeke"
                title="Talk to Zeke"
                className="flex size-8 items-center justify-center rounded-md text-foreground-icon-secondary outline-none hover:bg-background-secondary-hover focus-visible:ring-2 focus-visible:ring-border-focus-ring"
              >
                <RiMicLine className="size-4" aria-hidden />
              </Link>
              {sessionId && !showHistory ? (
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
            {purchaseId ? (
              <div className="min-h-0 flex-1">{purchase?.id === purchaseId ? <PurchaseChat key={purchaseId} purchase={purchase} /> : <ChatFallback />}</div>
            ) : showHistory ? (
              <PanelHistory
                activeSessionId={sessionId}
                onPick={openSession}
                onNewChat={() => startNew()}
                onBack={() => setShowHistory(false)}
              />
            ) : (
              <>
                <ZekeContacts />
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
              </>
            )}
          </motion.aside>
        ) : null}</AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}

/** Wide enough for the menu, the chat and a purchase side by side (Tailwind's `xl`). */
const WIDE = "(min-width: 1280px)";

function useWide() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(WIDE);
      query.addEventListener("change", onChange);
      return () => query.removeEventListener("change", onChange);
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}

/**
 * Whether this part of the page has hydrated. The menu and headers stream in behind Suspense, after the
 * provider already knows the screen and what was open, so they must first draw what the server drew.
 */
function useHydrated() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
}

/** Put on a purchase page so the chat beside it knows which purchase it is about. */
export function PurchaseChatContext({ id, title, sessionId }: PurchaseChatInfo) {
  const setPurchase = useContext(Ctx)?.setPurchase;
  useEffect(() => {
    setPurchase?.({ id, title, sessionId });
  }, [setPurchase, id, title, sessionId]);
  return null;
}

/**
 * The conversation about one purchase. It is for asking and changing things; the record next to it holds
 * the figures and the decision, so the chat never repeats them.
 */
function PurchaseChat({ purchase, onHide }: { purchase: PurchaseChatInfo; onHide?: () => void }) {
  const key = `zeke:purchase-chat:${purchase.id}`;
  // Fixed when the chat opens: a session that starts later belongs to this same chat and must not remount it.
  const [sessionId] = useState(() => purchase.sessionId ?? localStorage.getItem(key) ?? undefined);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {onHide ? (
        <div className="flex h-14 shrink-0 items-center justify-between gap-2 ps-4 pe-2.5">
          <span className="text-body-medium text-text-primary" translate="no">
            Zeke
          </span>
          <Button size="small" variant="ghost" iconOnly leadingIcon={RiCloseLine} aria-label="Hide the chat" onClick={onHide} />
        </div>
      ) : null}
      <div className="min-h-0 flex-1">
        <AgentChat
          embedded
          sessionId={sessionId}
          placeholder="Ask about this purchase…"
          context={`The buyer is looking at purchase ${purchase.id} (${purchase.title}). "This", "it" and "the order" mean that purchase. The page beside this chat already shows its price, quotes, status and buttons, so don't repeat those: say only what the page doesn't.`}
          onSessionStarted={(id) => localStorage.setItem(key, id)}
          emptyState={<p className="text-body-regular text-text-secondary">Ask why, change the quantity or date, or tell Zeke what to do next.</p>}
        />
      </div>
    </div>
  );
}

/** Past chats that never became a purchase. A purchase keeps its own conversation. */
export function PastChatsButton() {
  const showPast = useContext(Ctx)?.showPast;
  return (
    <Button size="small" variant="ghost" onClick={showPast}>
      Past chats
    </Button>
  );
}

/** The Ask Zeke button for page headers and the top bar. */
export function AskZekeButton({ className, compact = false }: { className?: string; compact?: boolean }) {
  // Outside the provider (error and not-found boundaries) there's no panel to open: render nothing.
  const ctx = useContext(Ctx);
  const hydrated = useHydrated();
  if (!ctx) return null;
  const { toggle } = ctx;
  const open = hydrated && ctx.open;
  const button = (
    <button
      type="button"
      onClick={toggle}
      onPointerEnter={preloadAgentChat}
      onFocus={preloadAgentChat}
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
  // One metallic ring in the app: the header's Ask Zeke. The phone top bar's icon stays plain.
  return compact ? button : <LazyMetalFrame>{button}</LazyMetalFrame>;
}

/** Ask Zeke in a page header. Below laptop width the top bar already has it, so the header leaves it out. */
export function HeaderAskZeke() {
  // The chat is already on screen beside a purchase, so the button would only repeat it.
  const beside = useContext(Ctx)?.beside;
  if (useHydrated() && beside) return null;
  return (
    <span className="hidden lg:inline-flex">
      <AskZekeButton />
    </span>
  );
}

/**
 * The liquid-metal ring (WebGL) around Ask Zeke. ZekeMetalButton renders the plain button until the page
 * has hydrated, so first paint never waits on WebGL. Under reduced motion it stays plain.
 */
function LazyMetalFrame({ children }: { children: ReactNode }) {
  return (
    <ZekeMetalButton preset="chromatic" strength={0.6} className="mfx-keep-visible rounded-md">
      {children}
    </ZekeMetalButton>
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
      <AnimatedCollapse open={expanded}>
        <div className="pb-2">
          <ZekeIdentityCard identity={identity} compact />
          <Link href="/settings/zeke" className="text-caption-1-medium text-accent-700 hover:underline">
            Manage in Settings
          </Link>
        </div>
      </AnimatedCollapse>
    </div>
  );
}

interface ChatSummary {
  sessionId: string;
  title: string;
  at: string;
  messageCount: number;
}

/** Inline chat history inside the Zeke Side Copilot (Omnea / Notion / Ramp pattern). */
function PanelHistory({
  activeSessionId,
  onPick,
  onNewChat,
  onBack,
}: {
  activeSessionId?: string;
  onPick: (sessionId: string) => void;
  onNewChat: () => void;
  onBack: () => void;
}) {
  const [chats, setChats] = useState<ChatSummary[] | null>(null);
  const [query, setQuery] = useState("");
  const fade = useScrollFade();

  useEffect(() => {
    let active = true;
    fetch("/api/chats")
      .then((res) => (res.ok ? res.json() : { chats: [] }))
      .then((data: { chats?: ChatSummary[] }) => {
        if (active) setChats(data.chats ?? []);
      })
      .catch(() => {
        if (active) setChats([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    if (!chats) return [];
    const q = query.trim().toLowerCase();
    return q ? chats.filter((c) => c.title.toLowerCase().includes(q)) : chats;
  }, [chats, query]);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-2.5 border-b border-separator-border p-3">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 rounded-md text-caption-1-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring"
          >
            <RiArrowLeftLine className="size-3.5 rtl:-scale-x-100" aria-hidden />
            Back to chat
          </button>
          <Button size="small" variant="secondary" leadingIcon={RiAddLine} onClick={onNewChat}>
            New chat
          </Button>
        </div>
        <SearchField
          aria-label="Search past chats"
          placeholder="Search chat history…"
          size="small"
          value={query}
          onChange={setQuery}
        />
      </div>

      <div className="relative min-h-0 flex-1">
        <div onScroll={fade.onScroll} className="h-full overflow-y-auto overscroll-contain p-2">
          {chats === null ? (
            <p className="px-2 py-6 text-center text-caption-1-regular text-text-tertiary">Loading chats…</p>
          ) : filtered.length === 0 ? (
            <p className="px-2 py-6 text-center text-caption-1-regular text-text-secondary">
              {chats.length === 0 ? "No past chats yet." : "No chats match your search."}
            </p>
          ) : (
            <ul className="flex flex-col gap-0.5">
              {filtered.map((chat) => {
                const isCurrent = chat.sessionId === activeSessionId;
                return (
                  <li key={chat.sessionId}>
                    <button
                      type="button"
                      onClick={() => onPick(chat.sessionId)}
                      className={cx(
                        "flex w-full flex-col gap-0.5 rounded-lg px-2.5 py-2 text-start outline-none transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-border-focus-ring",
                        isCurrent
                          ? "bg-background-secondary-default text-text-primary"
                          : "text-text-primary hover:bg-background-secondary-hover",
                      )}
                    >
                      <span className="truncate text-body-2-medium">{chat.title}</span>
                      <span className="text-caption-2-regular tabular-nums text-text-tertiary">
                        {shortTime(chat.at)} · {chat.messageCount} msgs
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <ScrollFade progress={fade.progress} />
      </div>
    </div>
  );
}
