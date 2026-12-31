"use client";

import { ClientError, type MessagePart } from "eve/client";
import {
  activeTurn,
  activity,
  failure,
  interaction,
  interactions,
  turns,
  type Activity,
} from "eve/events";
import { useEveAgent } from "eve/react";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { RiAddLine, RiAlertLine, RiArrowLeftLine, RiStopFill } from "@remixicon/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Conversation,
  ConversationContent,
  ConversationScrollButton,
  ConversationTopFade,
} from "@/components/ai-elements/conversation";
import { Message, MessageContent } from "@/components/ai-elements/message";
import {
  PromptInput,
  PromptInputButton,
  type PromptInputMessage,
  PromptInputSubmit,
  PromptInputTextarea,
  usePromptInputAttachments,
} from "@/components/ai-elements/prompt-input";
import { Button } from "@/components/base/buttons/button";
import { Spinner } from "@/components/base/spinner/spinner";
import { Trace, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { orbStateForTool, ZekeThinkingOrb } from "@/components/zeke/libraries-fx";
import { PurchaseLinkChip } from "@/components/zeke/live-purchase-card";
import { EASE_OUT, INSTANT } from "@/components/zeke/motion-primitives";
import { OpenUIMessageText } from "@/components/zeke/openui-message";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import { cx } from "@/utils/cx";
import { AgentMessage, extractRestockIds, WORKING_LINES } from "./agent-message";
import { WEB_CHAT_AGENT } from "@/app/eve-agent";

const DEFAULT_AGENT_NAME = "Zeke";
const AGENT_NAME = WEB_CHAT_AGENT ?? DEFAULT_AGENT_NAME;

type AgentChatProps = Omit<Parameters<typeof AgentChatSession>[0], "onNewChat">;

/**
 * The chat, plus "New chat". A new chat on /s rewrites the address bar to /s/<id> without the
 * router seeing it, so pushing /s would keep this chat mounted; there it starts afresh in place.
 * Anywhere else it is an ordinary client navigation to /s.
 */
export function AgentChat(props: AgentChatProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [chatKey, setChatKey] = useState(0);
  const startNewChat = () => {
    if (pathname === "/s" && props.sessionId === undefined && !props.initialPrompt?.trim()) {
      History.prototype.replaceState.call(window.history, window.history.state, "", "/s");
      setChatKey((key) => key + 1);
      router.refresh();
      return;
    }
    router.push("/s");
  };
  return <AgentChatSession key={chatKey} {...props} onNewChat={startNewChat} />;
}

function AgentChatSession({
  sessionId,
  sessionless = false,
  initialPrompt,
  embedded = false,
  onSessionStarted,
  emptyState,
  emptyFooter,
  history,
  initialLinkedRestockIds,
  backHref,
  backLabel,
  onNewChat,
  context,
  placeholder = "Send a message…",
}: {
  readonly sessionId?: string;
  readonly sessionless?: boolean;
  /** Text typed elsewhere (Home's message box), sent once when a new chat opens. */
  readonly initialPrompt?: string;
  /** Inside the Zeke side panel: fit the container, keep the page's URL, report the session instead. */
  readonly embedded?: boolean;
  readonly onSessionStarted?: (sessionId: string) => void;
  /** Shown above the composer before the first message, in embedded mode. */
  readonly emptyState?: ReactNode;
  /** Shown under the composer before the first message (quick starts, recent chats). */
  readonly emptyFooter?: ReactNode;
  /** A saved chat's text from the server, shown until the live session has replayed its messages. */
  readonly history?: readonly { readonly role: "user" | "assistant"; readonly text: string }[];
  /** Purchase ids already linked to this session in storage (for /s/[sessionId] initial paint). */
  readonly initialLinkedRestockIds?: readonly string[];
  /** Where the header's back link goes, e.g. the chat archive. */
  readonly backHref?: string;
  readonly backLabel?: string;
  readonly onNewChat?: () => void;
  /** What the buyer is looking at, sent with each message for that turn only and never shown. */
  readonly context?: string;
  readonly placeholder?: string;
}) {
  const router = useRouter();
  const reduced = useReducedMotion();
  // A saved chat paints its text first; the live replay then fades in over it.
  const hadHistory = useRef((history?.length ?? 0) > 0).current;
  const pathname = usePathname();
  const panel = useOptionalZekePanel();
  // The purchase this chat is handing off to, while its page loads.
  const [openingId, setOpeningId] = useState<string>();
  const [isOpening, startOpening] = useTransition();
  const [cancellationError, setCancellationError] = useState<string>();
  const [hasInputText, setHasInputText] = useState(false);
  const hasSubmittedMessage = useRef(false);
  const handledCreatedRef = useRef<Set<string>>(new Set());
  const replaceSessionRoute = (nextSessionId: string) => {
    if (sessionId !== undefined) return;
    if (embedded) {
      onSessionStarted?.(nextSessionId);
      return;
    }
    // Framework routers (Next.js, TanStack Router) patch window.history; navigating
    // through them would remount this route and detach the active stream.
    History.prototype.replaceState.call(
      window.history,
      window.history.state,
      "",
      `/s/${encodeURIComponent(nextSessionId)}`,
    );
  };
  const agent = useEveAgent({
    agent: WEB_CHAT_AGENT,
    prewarm: hasInputText,
    initialSession:
      sessionId === undefined
        ? undefined
        : {
            sessionId,
            streamIndex: 0,
          },
    resume: sessionId !== undefined,
    onSessionChange(session) {
      if (hasSubmittedMessage.current && session !== undefined) {
        replaceSessionRoute(session.sessionId);
      }
    },
  });

  const isBusy = agent.status === "busy";
  // A turn waiting on a person is open while the store is idle; it still takes steering and Stop.
  const turnOpen = activeTurn(agent.view) !== undefined;
  const isResuming = agent.status === "resuming";
  const isEmpty = agent.messages.length === 0;
  const lastMessage = agent.messages.at(-1);
  const isPendingAssistantShell =
    lastMessage?.role === "assistant" && lastMessage.parts.length === 0;
  const now = activity(agent.view);
  // Show what the agent is doing until its message has something to show, unless it waits on you.
  const showPendingThinking =
    isBusy &&
    now.kind !== "waiting-on-interaction" &&
    (lastMessage?.role !== "assistant" || isPendingAssistantShell);
  const failed =
    isBusy || isResuming ? undefined : failure(agent.view, turns(agent.view).at(-1)?.turnId);
  const turnFailure =
    failed?.code === "MODEL_CALL_FAILED"
      ? "Zeke's model is busy right now (usually a rate limit). Nothing was lost: your purchases and approvals are saved. Try again in a minute."
      : failed?.message;
  const errorMessage = cancellationError ?? agent.error?.message ?? turnFailure;
  // Until the live stream has replayed this chat, paint the saved text so it never looks empty.
  const showHistory = isEmpty && (history?.length ?? 0) > 0;
  // A new chat opens on its start screen; one started with a prompt goes straight to the conversation.
  const hasConversationContent = (sessionless && Boolean(initialPrompt?.trim())) || !isEmpty || showHistory || errorMessage !== undefined;
  const showConversationLayout = isResuming || hasConversationContent;
  const activeSessionId = sessionId ?? agent.session?.sessionId;
  // A session that ended outside eve never settles its requests, so they stay open, yet it
  // accepts no answer. Once the server says so, stop offering them.
  const sessionEnded =
    agent.error instanceof ClientError && agent.error.code === "session_not_active";
  // Answers are accepted while work runs; the server's settlement closes each request.
  const canRespond = (interactionId: string) =>
    !isResuming && !sessionEnded && interaction(agent.view, interactionId)?.status === "open";
  // A tool call can ask several questions at once, and its message part holds only the latest.
  const questionsFor = (callId: string) =>
    interactions(agent.view).filter(
      (input) => input.request.kind === "question" && input.call?.callId === callId,
    );

  const requestCancellation = () => {
    setCancellationError(undefined);
    void agent.cancel().catch((error: unknown) => {
      setCancellationError(toErrorMessage(error));
    });
  };

  const handleSubmit = async (message: PromptInputMessage) => {
    const text = message.text.trim();
    if ((text.length === 0 && message.files.length === 0) || isResuming) return;

    setHasInputText(false);
    setCancellationError(undefined);
    hasSubmittedMessage.current = true;
    if (agent.session !== undefined) replaceSessionRoute(agent.session.sessionId);
    const options = { ...(turnOpen ? { turnPolicy: "steer" as const } : {}), ...(context ? { clientContext: context } : {}) };

    if (message.files.length === 0) {
      await agent.send(text, options);
      return;
    }

    const parts: MessagePart[] = [];
    if (text.length > 0) {
      parts.push({ text, type: "text" });
    }
    for (const file of message.files) {
      parts.push({
        data: file.url,
        filename: file.filename,
        mediaType: file.mediaType,
        type: "file",
      });
    }

    await agent.send(parts, options);
  };

  const sentInitialPrompt = useRef(false);
  useEffect(() => {
    const text = initialPrompt?.trim();
    if (!text || sessionId !== undefined || sentInitialPrompt.current || isResuming) return;
    sentInitialPrompt.current = true;
    void handleSubmit({ text, files: [] });
    // handleSubmit is recreated each render; the ref guard keeps this to one send.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPrompt, sessionId, isResuming]);

  const linkedRestockIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    const add = (id: string) => {
      if (id && !seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    };
    for (const id of initialLinkedRestockIds ?? []) add(id);
    for (const m of agent.messages) {
      for (const id of extractRestockIds(m)) add(id);
      if (m.role === "assistant") {
        for (const p of m.parts) {
          if (p.type === "text") {
            for (const match of p.text.matchAll(/\b(?:Decision|ReviewCard)\(\s*"([^"]+)"/g)) {
              if (match[1]) add(match[1]);
            }
          }
        }
      }
    }
    return ids;
  }, [initialLinkedRestockIds, agent.messages]);

  // Smooth Omnea-style handoff: when a live turn creates a single new purchase/proposal, open its
  // record in the main view and keep the active chat docked beside it in the Zeke panel. This runs
  // as soon as the save comes back, not when Zeke finishes the reply: the turn keeps running on the
  // server and the docked chat picks it up, so the buyer isn't left watching the chat for seconds.
  useEffect(() => {
    if (!hasSubmittedMessage.current || lastMessage?.role !== "assistant") return;
    const created: string[] = [];
    for (const p of lastMessage.parts) {
      if (p.type !== "tool" || p.output === undefined) continue;
      if (p.name === "clarify_or_structure_request") {
        const out = p.output as { saved?: unknown; restockId?: unknown };
        if (out.saved === true && typeof out.restockId === "string") created.push(out.restockId);
      } else if (p.name === "propose_restock") {
        const out = p.output as { status?: unknown; restockId?: unknown };
        if (out.status === "proposed" && typeof out.restockId === "string") created.push(out.restockId);
      }
    }
    const freshIds = [...new Set(created)].filter((id) => !handledCreatedRef.current.has(id));
    for (const id of freshIds) handledCreatedRef.current.add(id);
    if (freshIds.length !== 1) return;

    const targetId = freshIds[0]!;
    const targetHref = `/conversations/${targetId}`;
    if (pathname === targetHref) return;
    if (!embedded && activeSessionId) panel?.dockSession(activeSessionId);
    setOpeningId(targetId);
    // In a transition, so this page stays put (with "Opening…") until the purchase page is ready.
    startOpening(() => router.push(targetHref));
  }, [lastMessage, activeSessionId, embedded, pathname, panel, router]);

  const composer = (
    <PromptInput onSubmit={handleSubmit}>
      <PromptInputTextarea
        disabled={isResuming}
        onChange={(event) => setHasInputText(event.currentTarget.value.trim().length > 0)}
        placeholder={placeholder}
      />
      <ComposerAction
        hasInputText={hasInputText}
        canCancel={turnOpen}
        isResuming={isResuming}
        onCancel={requestCancellation}
      />
    </PromptInput>
  );

  return (
    <div
      className={cx(
        "flex flex-col overflow-hidden text-text-primary",
        // Inside the app shell: fill the main column, above the phone tab bar, never under the rail.
        embedded ? "h-full bg-background-primary-default" : "h-[calc(100dvh-3.5rem-env(safe-area-inset-bottom))] bg-background-full lg:h-dvh",
      )}
    >
      {showConversationLayout && !embedded ? (
        <ChatHeader canStartNewChat={activeSessionId !== undefined} onNewChat={onNewChat} backHref={backHref} backLabel={backLabel} />
      ) : null}

      {showConversationLayout && !embedded && isOpening && openingId ? (
        <div className="shrink-0 border-b border-separator-border bg-background-primary-default" role="status">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 px-4 py-2 sm:px-6">
            <Spinner size="xs" aria-hidden className="text-foreground-icon-tertiary" />
            <span className="text-caption-1-medium text-text-secondary">Request saved. Opening the purchase…</span>
          </div>
        </div>
      ) : showConversationLayout && !embedded && linkedRestockIds.length > 0 ? (
        <div className="shrink-0 border-b border-separator-border bg-background-primary-default">
          <div className="mx-auto flex w-full max-w-3xl items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6">
            <span className="shrink-0 text-caption-1-medium text-text-tertiary">
              {linkedRestockIds.length === 1 ? "Linked purchase" : "Linked purchases"}
            </span>
            {linkedRestockIds.map((id) => (
              <PurchaseLinkChip key={id} compact restockId={id} sessionId={activeSessionId} />
            ))}
          </div>
        </div>
      ) : null}

      {showConversationLayout ? (
        <Conversation
          className="min-h-0 flex-1"
          initial={sessionId === undefined ? undefined : false}
          resize={activeSessionId === undefined ? "smooth" : "instant"}
          scrollRestorationKey={
            isEmpty || activeSessionId === undefined
              ? undefined
              : `eve:web-chat-scroll:${activeSessionId}`
          }
        >
          <ConversationTopFade className="top-0" />
          <ConversationContent className={embedded ? "w-full gap-5 px-4 pt-4 pb-6" : "mx-auto w-full max-w-3xl gap-6 px-4 pt-6 pb-8 sm:px-6"}>
            {/* The saved text and the live replay render the same way; when the replay arrives the
                saved copy pops out of flow and fades over it, so nothing remounts with a jump. */}
            <AnimatePresence initial={false} mode="popLayout">
              {showHistory ? (
                <motion.div
                  key="history"
                  exit={reduced ? undefined : { opacity: 0, transition: { duration: 0.15, ease: EASE_OUT } }}
                  className="flex flex-col [gap:inherit]"
                >
                  {history!.map((message, i) => (
                    <Message key={`history-${i}`} from={message.role}>
                      <MessageContent>
                        {message.role === "assistant" ? (
                          <OpenUIMessageText text={message.text} isStreaming={false} />
                        ) : (
                          <p className="whitespace-pre-wrap">{message.text}</p>
                        )}
                      </MessageContent>
                    </Message>
                  ))}
                </motion.div>
              ) : null}
            </AnimatePresence>
            {!isEmpty ? (
              <motion.div
                initial={hadHistory && !reduced ? { opacity: 0 } : false}
                animate={{ opacity: 1 }}
                transition={reduced ? INSTANT : { duration: 0.15, ease: EASE_OUT }}
                className="flex flex-col [gap:inherit]"
              >
            {agent.messages.map((message) =>
              showPendingThinking &&
              isPendingAssistantShell &&
              message.id === lastMessage.id ? null : (
                <AgentMessage
                  canRespond={canRespond}
                  isLatest={message.id === lastMessage?.id && !isBusy}
                  key={message.id}
                  message={message}
                  sessionId={activeSessionId}
                  onSendText={(text) => handleSubmit({ text, files: [] })}
                  questionsFor={questionsFor}
                  view={agent.view}
                  onAnswers={async (answers) => {
                    setCancellationError(undefined);
                    await agent.respond(answers).catch((cause: unknown) => {
                      setCancellationError(
                        cause instanceof Error ? cause.message : "Unable to submit the answer.",
                      );
                    });
                  }}
                />
              ),
            )}
              </motion.div>
            ) : null}
            {showPendingThinking ? <PendingActivity activity={now} /> : null}
            {errorMessage ? <ErrorMessage message={errorMessage} /> : null}
          </ConversationContent>
          <ConversationScrollButton />
        </Conversation>
      ) : null}

      <div
        className={cx(
          "mx-auto w-full px-4 sm:px-6",
          embedded
            ? showConversationLayout
              ? "shrink-0 border-t border-separator-border px-3 py-3 sm:px-3"
              : "flex flex-1 flex-col justify-end gap-4 px-3 pb-3 sm:px-3"
            : showConversationLayout
              ? "max-w-3xl shrink-0 pt-2 pb-4 md:pb-6"
              : "flex max-w-2xl flex-1 flex-col items-center justify-center gap-6 pb-[10vh]",
        )}
      >
        {embedded && !showConversationLayout ? emptyState : null}
        {showConversationLayout || embedded
          ? null
          : (emptyState ?? (
              <div className="flex flex-col items-center gap-3 text-center">
                <h1 className="text-display-2-medium">{AGENT_NAME}</h1>
              </div>
            ))}
        <div className="flex w-full flex-col gap-6">
          {composer}
          {!showConversationLayout && !embedded ? emptyFooter : null}
        </div>
      </div>
    </div>
  );
}

function ComposerAction({
  hasInputText,
  canCancel,
  isResuming,
  onCancel,
}: {
  readonly hasInputText: boolean;
  readonly canCancel: boolean;
  readonly isResuming: boolean;
  readonly onCancel: () => void;
}) {
  const attachments = usePromptInputAttachments();
  const canSubmit = hasInputText || attachments.files.length > 0;

  if (!canCancel || canSubmit) {
    return <PromptInputSubmit disabled={isResuming} />;
  }

  return (
    <PromptInputButton
      aria-label="Stop"
      className="absolute bottom-2.5 end-2.5"
      iconOnly
      leadingIcon={RiStopFill}
      onClick={onCancel}
      variant="secondary"
    />
  );
}

function ErrorMessage({ message }: { readonly message: string }) {
  return (
    <Message className="max-w-full" from="assistant">
      <MessageContent>
        <div
          className="flex w-full items-start gap-3 rounded-lg border border-border-error-default/40 bg-background-primary-default px-3 py-2.5"
          role="alert"
        >
          <RiAlertLine className="mt-0.5 size-4 shrink-0 text-text-error-primary" />
          <div className="min-w-0">
            <p className="text-body-medium text-text-primary">Zeke couldn&apos;t finish that</p>
            <p className="mt-0.5 text-body-regular text-text-secondary">{message}</p>
          </div>
        </div>
      </MessageContent>
    </Message>
  );
}

function ChatHeader({
  canStartNewChat,
  onNewChat,
  backHref,
  backLabel,
}: {
  readonly canStartNewChat: boolean;
  readonly onNewChat?: () => void;
  readonly backHref?: string;
  readonly backLabel?: string;
}) {
  return (
    <header className="relative z-20 h-14 shrink-0">
      <div className="relative mx-auto flex h-full w-full max-w-3xl items-center justify-center bg-background-full px-24">
        {backHref ? (
          <Link
            href={backHref}
            className="absolute start-4 top-1/2 inline-flex -translate-y-1/2 items-center gap-1.5 rounded-md px-1.5 py-1 text-body-2-medium text-text-secondary outline-none hover:text-text-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring sm:start-6"
          >
            <RiArrowLeftLine className="size-4 rtl:-scale-x-100" aria-hidden />
            <span className="hidden sm:inline">{backLabel ?? "Back"}</span>
            <span className="sr-only sm:hidden">{backLabel ?? "Back"}</span>
          </Link>
        ) : null}
        <span className="truncate text-body-regular text-text-tertiary">{AGENT_NAME}</span>
        {canStartNewChat ? (
          <Button
            aria-label="Start a new chat"
            className="absolute end-4 top-1/2 -translate-y-1/2 pe-4 sm:end-6"
            leadingIcon={RiAddLine}
            onClick={onNewChat}
            size="small"
            type="button"
            variant="ghost"
          >
            <span className="hidden sm:inline">New chat</span>
          </Button>
        ) : null}
      </div>
    </header>
  );
}

function PendingActivity({ activity }: { readonly activity: Activity }) {
  const orbState =
    activity.kind === "calling"
      ? orbStateForTool(activity.names[0])
      : activity.kind === "waiting-on-tasks"
        ? "connecting"
        : activity.kind === "compacting"
          ? "weaving"
          : "working";
  return (
    <Message aria-live="polite" from="assistant">
      <MessageContent>
        <Trace>
          <TraceLine status="running">
            <TraceIcon>
              <ZekeThinkingOrb size={20} state={orbState} />
            </TraceIcon>
            <TraceTitle>{activityLabel(activity)}</TraceTitle>
          </TraceLine>
        </Trace>
      </MessageContent>
    </Message>
  );
}

function activityLabel(activity: Activity): string {
  switch (activity.kind) {
    case "calling":
      // The buyer's words for what is running, never the raw tool ids.
      return friendlyLine(activity.names) ?? "Working…";
    case "waiting-on-tasks":
      return friendlyLine(activity.tasks.map((task) => task.name)) ?? "Waiting on a helper…";
    case "compacting":
      return "Compacting the conversation";
    default:
      return "Thinking…";
  }
}

function friendlyLine(names: readonly string[]): string | undefined {
  return names.map((name) => WORKING_LINES[name]).find((line) => line !== undefined);
}

function toErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Unable to cancel the response.";
}
