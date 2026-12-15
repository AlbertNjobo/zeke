"use client";

import type { CallState, SessionView } from "eve/events";
import { callState, call, part } from "eve/events";
import type {
  Interaction,
  EveInteractionPart,
  EveMessage,
  EveMessagePart,
  EveToolPart,
} from "eve/react";
import { signInEnding } from "eve/events";
import { usePathname } from "next/navigation";
import { useState, useTransition, type FormEvent, type ReactNode } from "react";
import {
  RiArrowRightSLine,
  RiBrainLine,
  RiCheckboxCircleLine,
  RiCheckLine,
  RiFileCopyLine,
  RiThumbDownLine,
  RiThumbUpLine,
  RiCloseCircleLine,
  RiExternalLinkLine,
  RiFileLine,
  RiImageLine,
  RiKeyLine,
  RiRobotLine,
  RiTerminalBoxLine,
  RiWrenchLine,
} from "@remixicon/react";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { OpenUIMessageText } from "@/components/zeke/openui-message";
import { BashToolContent, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { Button, ButtonLink } from "@/components/base/buttons/button";
import { Input } from "@/components/base/input/input";
import {
  Questionnaire,
  QuestionnaireActions,
  QuestionnaireChoice,
  QuestionnaireChoiceDescription,
  QuestionnaireChoices,
  QuestionnaireError,
  QuestionnaireInput,
  QuestionnaireItem,
  QuestionnaireSubmit,
  QuestionnaireTitle,
} from "@/components/ui/questionnaire";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceDescription,
  TraceIcon,
  TraceLine,
  TraceTitle,
} from "@/components/ui/trace";
import { InlineQuestionCard, InlineRequestForm, type ClarifyDraftInput } from "@/components/zeke/chat-request-card";
import { orbStateForTool, ZekeThinkingOrb } from "@/components/zeke/libraries-fx";
import { LivePurchaseCard, PurchaseLinkChip } from "@/components/zeke/live-purchase-card";
import { WebSearchCard } from "@/components/zeke/web-search-card";
import { AnimatedCollapse } from "@/components/zeke/motion-primitives";
import { rateReply } from "@/app/actions";
import { cx } from "@/utils/cx";

export type AgentAnswer = {
  readonly optionId?: string;
  readonly interactionId: string;
  readonly text?: string;
};

/** How a message answers what the agent asks. */
interface Asks {
  readonly canRespond: (interactionId: string) => boolean;
  readonly onAnswers: (answers: readonly AgentAnswer[]) => void | Promise<void>;
  /** Every question a call asked; its part holds only the latest. */
  readonly questionsFor: (callId: string) => readonly Interaction[];
}

type EveFilePart = Extract<EveMessagePart, { type: "file" }>;
type Step = Extract<EveMessagePart, { type: "reasoning" | "tool" }>;

/** Zeke's picture-and-pages web search, shown as a live card. */
const SEARCH_TOOL = "search_products";

export function extractRestockIds(message: EveMessage): string[] {
  if (message.role !== "assistant") return [];
  const toolParts = message.parts.filter((p): p is EveToolPart => p.type === "tool" && p.output !== undefined);
  return [
    ...new Set(
      toolParts.flatMap((p) => {
        const out = p.output as { restockId?: unknown; saved?: unknown } | undefined;
        const inp = p.input as { restockId?: unknown } | undefined;
        if (p.name === "clarify_or_structure_request" && out?.saved !== true) return [];
        const id = typeof out?.restockId === "string" ? out.restockId : typeof inp?.restockId === "string" ? inp.restockId : undefined;
        return id ? [id] : [];
      }),
    ),
  ];
}

function appEventLabel(rawText: string): string | null {
  const text = rawText.trimStart();
  if (!text.startsWith("[App]") && !text.startsWith("[Inbound ") && !text.startsWith("[Call transcript ")) {
    return null;
  }
  const lower = text.toLowerCase();
  if (lower.includes("confirmed purchase request")) return "You confirmed the request";
  if (lower.includes("approved restock")) return "You approved the reorder";
  if (lower.includes("shortlist") && lower.includes("approved")) return "You approved the shortlist";
  if (lower.includes("rejected the shortlist")) return "You rejected the shortlist";
  if (lower.includes("stopped the search")) return "You stopped the supplier search";
  if (lower.includes("wants new suppliers")) return "Asked Zeke to search for new suppliers";
  if (lower.includes("approved po") || lower.includes("policy approvals completed") || lower.includes("was sent to the supplier")) {
    return "You approved and sent the PO";
  }
  if (lower.includes("held po")) return "You held the PO";
  if (lower.includes("skipped restock")) return "You dropped this purchase";
  if (lower.includes("created purchase request")) return "You created a purchase request";
  if (lower.includes("confirmed") && lower.includes("quote")) return "You confirmed a supplier quote";
  if (lower.includes("go with the quotes already in")) return "You chose to compare current quotes";
  if (lower.includes("answered")) return "You answered a supplier question";
  if (lower.includes("cut the amount")) return "You reduced the order quantity";
  if (lower.includes("asked for more quotes")) return "You asked for more quotes";
  if (lower.includes("retried the failed")) return "You retried failed quote requests";
  if (lower.includes("carried on without")) return "You dropped failed sends";
  if (lower.includes("replied to")) return "You replied to a supplier";
  if (lower.includes("counter-offer")) return "You sent a counter-offer";
  if (lower.includes("raised the spend cap")) return "You raised the spend cap";
  if (lower.includes("stock check")) return "Ran a stock check";
  if (
    lower.includes("replies were filed") ||
    lower.includes("supplier email from") ||
    lower.includes("whatsapp message from") ||
    lower.includes("phone call transcript") ||
    lower.includes("text message from")
  ) {
    return "New supplier reply received";
  }
  return "Updated in Zeke";
}

export function AgentMessage({
  message,
  view,
  isLatest = false,
  sessionId,
  onSendText,
  ...asks
}: Asks & {
  readonly message: EveMessage;
  readonly view: SessionView;
  readonly isLatest?: boolean;
  readonly sessionId?: string;
  readonly onSendText?: (text: string) => void | Promise<void>;
}) {
  const pathname = usePathname();
  const viewingPurchaseId = pathname?.match(/^\/conversations\/([^/?#]+)/)?.[1];

  if (message.role === "user") {
    const rawUserText = message.parts
      .filter((p): p is Extract<EveMessagePart, { type: "text" }> => p.type === "text")
      .map((p) => p.text)
      .join("\n");
    const eventText = appEventLabel(rawUserText);
    if (eventText) {
      return (
        <div className="my-1 flex items-center gap-2.5 text-caption-1-regular text-text-tertiary" role="status">
          <span className="h-px flex-1 bg-separator-border" aria-hidden />
          <span>{eventText}</span>
          <span className="h-px flex-1 bg-separator-border" aria-hidden />
        </div>
      );
    }
  }

  const toolParts =
    message.role === "assistant"
      ? message.parts.filter((p): p is EveToolPart => p.type === "tool" && p.output !== undefined)
      : [];

  // Every purchase Zeke touched gets a live card on the latest turn and a persistent clickable link chip
  // on earlier messages so links never disappear as the chat continues.
  const restockIds = extractRestockIds(message);

  // A reply that already shows a purchase's decision as an OpenUI block doesn't get a second live card.
  const shownInBlocks = new Set(
    message.parts.flatMap((p) =>
      p.type === "text" ? [...p.text.matchAll(/\b(?:Decision|ReviewCard)\(\s*"([^"]+)"/g)].map((m) => m[1]!) : [],
    ),
  );
  const visibleRestockIds = restockIds.filter((id) => !shownInBlocks.has(id) && id !== viewingPurchaseId);

  const interactiveCards = [
    ...toolParts.flatMap((p) => {
      if (p.name === "clarify_or_structure_request") {
        const out = p.output as { saved?: boolean; missing?: string[] };
        if (isLatest && onSendText && out.saved === false && (out.missing?.length ?? 0) > 0) {
          return [<InlineRequestForm key={`clarify-${p.callId}`} draft={p.input as ClarifyDraftInput | undefined} onSubmit={onSendText} />];
        }
      }
      // A question not tied to a purchase has no live card to carry it.
      if (p.name === "ask_buyer" && isLatest) {
        const inp = p.input as { restockId?: string; question?: string; options?: string[] } | undefined;
        const out = p.output as { questionId?: string; restockId?: string; question?: string; options?: string[] };
        const question = out.question ?? inp?.question;
        const options = out.options ?? inp?.options ?? [];
        if (!(out.restockId ?? inp?.restockId) && question && options.length > 0) {
          return [<InlineQuestionCard key={`ask-${p.callId}`} questionId={out.questionId} question={question} options={options} onSendText={onSendText} />];
        }
      }
      return [];
    }),
    ...(isLatest
      ? visibleRestockIds.map((id) => <LivePurchaseCard key={`live-${id}`} restockId={id} sessionId={sessionId} className="mt-3" />)
      : visibleRestockIds.length > 0
        ? [
            <div key="linked-chips" className="mt-2.5 flex flex-wrap gap-2">
              {visibleRestockIds.map((id) => (
                <PurchaseLinkChip key={`chip-${id}`} restockId={id} sessionId={sessionId} />
              ))}
            </div>,
          ]
        : []),
  ];

  return (
    <Message
      data-optimistic={message.metadata?.optimistic ? "true" : undefined}
      from={message.role}
    >
      <MessageContent>
        {blocksOf(message.parts, asks).map((block, index) =>
          Array.isArray(block) ? (
            <Steps asks={asks} key={partKey(block[0]!, index)} steps={block} view={view} />
          ) : (
            <AgentMessagePart
              asks={asks}
              isAssistant={message.role === "assistant"}
              key={partKey(block, index)}
              onSendText={onSendText}
              part={block}
            />
          ),
        )}
        {interactiveCards}
        {message.role === "assistant" && isLatest ? <FollowUps parts={message.parts} onSendText={onSendText} /> : null}
        {message.role === "assistant" ? <ReplyActions parts={message.parts} /> : null}
      </MessageContent>
    </Message>
  );
}

/**
 * A message's parts, with each run of steps (reasoning and calls) gathered into one list. A call
 * that asks a question shows as that question instead, and the model waiting on or cancelling
 * its own tasks isn't activity to show.
 */
function blocksOf(parts: readonly EveMessagePart[], asks: Asks): (EveMessagePart | Step[])[] {
  const blocks: (EveMessagePart | Step[])[] = [];
  for (const part of parts) {
    if (part.type === "tool" && part.kind === "control") continue;
    // A web search gets its own live card in the reply instead of folding into the steps list.
    const isStep =
      part.type === "reasoning" ||
      (part.type === "tool" && part.name !== SEARCH_TOOL && asks.questionsFor(part.callId).length === 0);
    const last = blocks.at(-1);
    if (!isStep) blocks.push(part);
    else if (Array.isArray(last)) last.push(part as Step);
    else blocks.push([part as Step]);
  }
  return blocks;
}

function AgentMessagePart({
  asks,
  isAssistant,
  onSendText,
  part,
}: {
  readonly asks: Asks;
  readonly isAssistant: boolean;
  readonly onSendText?: (text: string) => void | Promise<void>;
  readonly part: EveMessagePart;
}) {
  switch (part.type) {
    case "text":
      if (isAssistant) {
        return (
          <OpenUIMessageText
            isStreaming={part.state === "streaming"}
            onSendText={onSendText}
            text={part.text}
          />
        );
      }
      return (
        <MessageResponse caret="block" isAnimating={part.state === "streaming"}>
          {part.text}
        </MessageResponse>
      );
    case "file":
      return <AttachmentPart part={part} />;
    case "interaction":
      return <InteractionPrompt asks={asks} part={part} />;
    case "tool":
      if (part.name === SEARCH_TOOL) {
        return <WebSearchCard input={part.input} output={part.output} error={part.error?.message} onSendText={onSendText} />;
      }
      return (
        <div className="space-y-4">
          {asks.questionsFor(part.callId).map((question) => {
            // The call's part shows an answer this client sent at once; the view, once eve has it.
            const { answer, ...request } =
              part.interaction?.interactionId === question.interactionId
                ? part.interaction
                : question;
            return (
              <QuestionRequest
                answer={answer}
                canRespond={asks.canRespond(request.interactionId)}
                interaction={request}
                key={request.interactionId}
                onAnswers={asks.onAnswers}
              />
            );
          })}
        </div>
      );
    default:
      return null;
  }
}

/**
 * A run of steps. Several fold into one line that opens while they work; an approval waits
 * below them, so it stays in view when the list is closed.
 */
function Steps({
  asks,
  steps,
  view,
}: {
  readonly asks: Asks;
  readonly steps: readonly Step[];
  readonly view: SessionView;
}) {
  const [open, setOpen] = useState<boolean>();
  const states = steps.map((step) => stepState(step, view));
  const working = states.some((state) => state === "working");
  const waiting = states.some((state) => state === "waiting");
  const failed = states.filter((state) => state === "failed").length;
  // A step that didn't work but that Zeke worked around is routine, not an error; only a run that
  // ended on a failure is shown as one.
  const endedInFailure = !working && !waiting && states.at(-1) === "failed";
  const lines = (
    <Trace>
      {steps.map((step, index) =>
        step.type === "reasoning" ? (
          <ReasoningLine key={partKey(step, index)} part={step} />
        ) : (
          <ToolLine key={step.callId} part={step} state={callState(view, step.callId)} />
        ),
      )}
    </Trace>
  );
  const approvals = steps.flatMap((step) =>
    step.type === "tool" &&
    step.interaction?.request.kind === "approval" &&
    step.interaction.status !== "settled"
      ? [step.interaction]
      : [],
  );

  // Once Zeke is done, the steps fold to one line rather than vanishing, so the reply below
  // stays where it is; the buyer can still open them.
  if (!working && !waiting && !endedInFailure && approvals.length === 0) {
    return <StepsSummary count={steps.length} took={duration(steps, view)} lines={lines} />;
  }

  const activeStep = steps.find((step, i) => states[i] === "working");

  return (
    <>
      {steps.length === 1 ? (
        lines
      ) : (
        <TraceCollapsible onOpenChange={setOpen} open={open ?? waiting}>
          <TraceCollapsibleTrigger>
            <TraceLine status={working ? "running" : endedInFailure ? "error" : undefined}>
              {working ? (
                <TraceIcon>
                  <ZekeThinkingOrb
                    size={20}
                    state={orbStateForTool(activeStep?.type === "tool" ? activeStep.name : undefined)}
                  />
                </TraceIcon>
              ) : null}
              <TraceTitle>
                {working
                  ? workingLine(activeStep)
                  : waiting
                    ? "Waiting for you"
                    : `Worked${duration(steps, view) ?? ""}`}
              </TraceTitle>
              <TraceDescription>
                {endedInFailure ? "Stopped on a step that didn't work" : `${steps.length} steps`}
              </TraceDescription>
            </TraceLine>
          </TraceCollapsibleTrigger>
          <TraceCollapsibleContent>{lines}</TraceCollapsibleContent>
        </TraceCollapsible>
      )}
      {approvals.map((interaction) => (
        <InteractionActions
          answer={interaction.answer}
          asks={asks}
          interaction={interaction}
          key={interaction.interactionId}
        />
      ))}
    </>
  );
}

/** A finished run of steps as one line ("Worked through 3 steps"), opening to the full list. */
function StepsSummary({ count, took, lines }: { readonly count: number; readonly took?: string; readonly lines: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="flex w-full min-w-0 flex-col">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="group/steps-summary flex w-fit max-w-full min-w-0 cursor-pointer items-center gap-1 rounded-md text-start outline-none focus-visible:ring-2 focus-visible:ring-border-focus-ring"
      >
        <TraceLine>
          <TraceTitle>
            Worked through {count} step{count === 1 ? "" : "s"}
          </TraceTitle>
          {took ? <TraceDescription>{took.trim()}</TraceDescription> : null}
        </TraceLine>
        <TraceIcon className="text-text-secondary transition-transform group-aria-expanded/steps-summary:rotate-90 motion-reduce:transition-none rtl:-scale-x-100">
          <RiArrowRightSLine />
        </TraceIcon>
      </button>
      <AnimatedCollapse open={open}>
        <div className="mt-2 mb-1 ms-[calc(--spacing(2)-1px)] min-w-0 border-s border-separator-border pe-1 ps-4">{lines}</div>
      </AnimatedCollapse>
    </div>
  );
}

function stepState(step: Step, view: SessionView): "working" | "waiting" | "failed" | "done" {
  if (step.type === "reasoning") return step.state === "streaming" ? "working" : "done";
  const state = callState(view, step.callId);
  if (state === "approval" || state === "blocked") return "waiting";
  const status = state === undefined ? "running" : CALL_LINES[state].status;
  return status === "error" ? "failed" : status === undefined ? "done" : "working";
}

/** " for 12s": from the first step's start to the last one's end, when facts report times. */
function duration(steps: readonly Step[], view: SessionView): string | undefined {
  const times = steps.flatMap((step) => {
    const observed = step.type === "tool" ? call(view, step.callId) : part(view, step.id ?? "");
    if (observed?.startedAt === undefined) return [];
    return [Date.parse(observed.startedAt), Date.parse(observed.endedAt ?? observed.startedAt)];
  });
  if (times.length === 0) return undefined;
  const seconds = Math.round((Math.max(...times) - Math.min(...times)) / 1000);
  if (seconds < 1) return undefined;
  return seconds < 60 ? ` for ${seconds}s` : ` for ${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}

/** What Zeke is doing, in the buyer's words, while each tool runs (Omnea's named progress lines). */
export const WORKING_LINES: Record<string, string> = {
  check_stock: "Checking your stock…",
  manage_stock: "Updating your stock…",
  propose_restock: "Working out what to reorder…",
  clarify_or_structure_request: "Writing up your request…",
  search_known_suppliers: "Checking your suppliers…",
  discover_new_suppliers: "Searching for new suppliers…",
  discover_suppliers: "Searching for new suppliers…",
  web_search: "Searching the web…",
  search_products: "Searching the web…",
  propose_shortlist: "Picking suppliers to ask…",
  add_supplier: "Adding the supplier…",
  send_rfqs: "Sending quote requests…",
  chase_rfq: "Reminding suppliers…",
  file_inbound_message: "Filing a supplier's reply…",
  parse_quote: "Reading the quote…",
  record_quote: "Recording the quote…",
  compare_quotes: "Comparing the quotes…",
  change_quantity: "Changing the quantity…",
  draft_po: "Drafting the purchase order…",
  send_po: "Sending the purchase order…",
  get_restock: "Looking up the purchase…",
  ask_buyer: "Writing a question for you…",
  write_audit_event: "Noting it in the log…",
};

function workingLine(step: Step | undefined): string {
  if (!step) return "Working…";
  if (step.type === "reasoning") return "Thinking…";
  return WORKING_LINES[step.name] ?? `${step.label}…`;
}

/** How a call's line reads in each state: its status, and a word on why. */
const CALL_LINES: Record<
  CallState,
  { readonly status?: "running" | "error" | "pending"; readonly note?: string }
> = {
  approval: { note: "Needs approval", status: "pending" },
  blocked: { note: "Waiting for you", status: "running" },
  cancelled: { note: "Stopped" },
  completed: {},
  failed: { note: "Didn't work", status: "error" },
  rejected: { note: "Denied" },
  requested: { status: "pending" },
  running: { status: "running" },
};

function ToolLine({
  part,
  state,
}: {
  readonly part: EveToolPart;
  readonly state: CallState | undefined;
}) {
  // A call the model is still writing has no row yet.
  const { note, status } = state === undefined ? { status: "running" as const } : CALL_LINES[state];
  // An answer waits on its approval until every approval asked with it is decided.
  const answered =
    state === "approval" && part.interaction?.answer !== undefined
      ? "Response submitted"
      : undefined;
  const Icon = part.name === "bash" ? RiTerminalBoxLine : part.kind === "agent" ? RiRobotLine : RiWrenchLine;
  const line = (
    <TraceLine status={status}>
      <TraceIcon>
        {status === "running" ? <ZekeThinkingOrb size={20} state={orbStateForTool(part.name)} /> : <Icon />}
      </TraceIcon>
      <TraceTitle>{status === "running" && WORKING_LINES[part.name] ? WORKING_LINES[part.name] : part.label}</TraceTitle>
      {(answered ?? note) ? <TraceDescription>{answered ?? note}</TraceDescription> : null}
    </TraceLine>
  );
  if (part.input === undefined && part.output === undefined && part.error === undefined)
    return line;

  return (
    <TraceCollapsible>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="space-y-2 text-text-primary">
        {part.name === "bash" ? (
          <BashToolContent
            errorText={part.error?.message}
            input={part.input}
            output={part.output}
          />
        ) : (
          <>
            {part.input === undefined ? null : <ToolInput input={part.input} />}
            <ToolOutput errorText={part.error?.message} output={part.output} />
          </>
        )}
      </TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function ReasoningLine({ part }: { readonly part: Extract<Step, { type: "reasoning" }> }) {
  const [open, setOpen] = useState<boolean>();
  const running = part.state === "streaming";
  const line = (
    <TraceLine status={running ? "running" : undefined}>
      <TraceIcon>
        <RiBrainLine />
      </TraceIcon>
      <TraceTitle>{running ? "Thinking" : "Thought"}</TraceTitle>
    </TraceLine>
  );
  if (part.text.length === 0) return line;

  return (
    <TraceCollapsible onOpenChange={setOpen} open={open ?? false}>
      <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
      <TraceCollapsibleContent className="whitespace-pre-wrap">{part.text}</TraceCollapsibleContent>
    </TraceCollapsible>
  );
}

function QuestionRequest({
  canRespond,
  interaction,
  answer,
  onAnswers,
}: {
  readonly canRespond: boolean;
  readonly interaction: Interaction;
  readonly answer?: AgentAnswer;
  readonly onAnswers: (responses: readonly AgentAnswer[]) => void | Promise<void>;
}) {
  const options = interaction.request.options ?? [];
  const acceptsFreeform = interaction.request.allowFreeform === true || options.length === 0;
  const disabled = !canRespond || answer !== undefined;

  const submitResponse = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get(interaction.interactionId);
    if (typeof value !== "string") {
      return;
    }

    const option = options.find(({ id }) => id === value);
    void onAnswers([
      option === undefined
        ? { interactionId: interaction.interactionId, text: value.trim() }
        : { optionId: option.id, interactionId: interaction.interactionId },
    ]);
  };

  return (
    <Questionnaire
      className="gap-4 rounded-lg border border-border-button-default bg-background-primary-default p-4"
      // Validation reads disabled answers as missing, so locking a submitted form in place would
      // flag it invalid. Remounting restores the answer from the response instead.
      key={disabled ? "locked" : "open"}
      onSubmit={submitResponse}
      shortcuts="numbers"
    >
      <QuestionnaireItem name={interaction.interactionId} required>
        <QuestionnaireTitle>{interaction.request.prompt}</QuestionnaireTitle>
        <QuestionnaireChoices>
          {options.map((option) => (
            <QuestionnaireChoice
              className={cx(answer?.optionId === option.id && "data-disabled:opacity-100")}
              defaultChecked={answer?.optionId === option.id}
              disabled={disabled}
              key={option.id}
              value={option.id}
            >
              {option.label}
              {option.description ? (
                <QuestionnaireChoiceDescription>
                  {option.description}
                </QuestionnaireChoiceDescription>
              ) : null}
            </QuestionnaireChoice>
          ))}
          {acceptsFreeform ? (
            <QuestionnaireInput
              aria-label="Answer"
              className={cx(answer?.text !== undefined && "disabled:opacity-100")}
              defaultValue={answer?.text}
              disabled={disabled}
              placeholder="Type your answer…"
            />
          ) : null}
        </QuestionnaireChoices>
        <QuestionnaireError />
      </QuestionnaireItem>
      {disabled ? null : (
        <QuestionnaireActions>
          <QuestionnaireSubmit size="small">Answer</QuestionnaireSubmit>
        </QuestionnaireActions>
      )}
    </Questionnaire>
  );
}

function AttachmentPart({ part }: { readonly part: EveFilePart }) {
  const label = part.filename ?? "Attachment";
  const detail = [part.mediaType, formatBytes(part.size)].filter(Boolean).join(" - ");
  const isImage = part.mediaType.startsWith("image/") && part.url !== undefined;
  const Icon = isImage ? RiImageLine : RiFileLine;
  const body = (
    <span className="flex max-w-sm items-center gap-3 rounded-xl border border-border-button-default bg-background-primary-default p-2 text-body-regular">
      {isImage ? (
        <img alt={label} className="size-12 shrink-0 rounded-md object-cover" src={part.url} />
      ) : (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-background-tertiary-default text-foreground-icon-tertiary">
          <Icon className="size-4" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-body-medium">{label}</span>
        {detail ? <span className="block truncate text-text-tertiary">{detail}</span> : null}
      </span>
      {part.url ? (
        <RiExternalLinkLine className="size-4 shrink-0 text-foreground-icon-tertiary" />
      ) : null}
    </span>
  );

  return part.url ? (
    <a href={part.url} rel="noreferrer" target="_blank">
      {body}
    </a>
  ) : (
    body
  );
}

/** An interaction no call carries: a sign-in, the budget prompt, or a question of its own. */
function InteractionPrompt({
  asks,
  part,
}: {
  readonly asks: Asks;
  readonly part: EveInteractionPart;
}) {
  const { request } = part;
  if (request.signIn !== undefined) return <SignInPrompt part={part} />;
  if (request.kind === "question") {
    return (
      <QuestionRequest
        answer={part.answer}
        canRespond={asks.canRespond(part.interactionId)}
        interaction={part}
        onAnswers={asks.onAnswers}
      />
    );
  }
  return <InteractionActions answer={part.answer} asks={asks} interaction={part} />;
}

function SignInPrompt({ part }: { readonly part: EveInteractionPart }) {
  const signIn = part.request.signIn;
  const name = signIn?.displayName ?? signIn?.name ?? "the service";
  const isAuthorized = part.outcome === "accepted";
  const isCompleted = part.status === "settled";
  const Icon = isAuthorized ? RiCheckboxCircleLine : isCompleted ? RiCloseCircleLine : RiKeyLine;
  const tone = isAuthorized
    ? "bg-notification-success-background text-notification-success-foreground"
    : isCompleted
      ? "bg-notification-error-background text-notification-error-foreground"
      : "bg-notification-information-background text-notification-information-foreground";
  const instructions = signIn?.instructions;
  const description = isCompleted
    ? isAuthorized
      ? `${name} connected.`
      : `${name} authorization ${signInEnding(part.outcome ?? "withdrawn")}${
          part.reason !== undefined ? ` (${part.reason})` : ""
        }.`
    : part.request.prompt;

  return (
    <div className="space-y-3 rounded-lg border border-border-button-default bg-background-primary-default p-3">
      <div className="flex items-start gap-3">
        <span className={cx("mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-full", tone)}>
          <Icon className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-body-medium text-text-primary">
            {isCompleted
              ? isAuthorized
                ? `${name} connected`
                : `${name} authorization ${signInEnding(part.outcome ?? "withdrawn")}`
              : `Connect ${name}`}
          </p>
          <p className="text-body-regular text-text-secondary">{description}</p>
          {!isCompleted && instructions !== undefined && instructions !== description ? (
            <p className="text-body-regular text-text-secondary">{instructions}</p>
          ) : null}
          {!isCompleted && signIn?.userCode ? (
            <div className="flex flex-wrap items-center gap-2 text-body-regular">
              <span className="text-text-tertiary">Code</span>
              <code className="rounded-md bg-background-tertiary-default px-2 py-1 font-mono">
                {signIn.userCode}
              </code>
            </div>
          ) : null}
          {!isCompleted && signIn?.url ? (
            <ButtonLink href={signIn.url} leadingIcon={RiExternalLinkLine} rel="noreferrer" size="small" target="_blank">
              Sign in with {name}
            </ButtonLink>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function formatBytes(size: number | undefined): string | undefined {
  if (size === undefined) {
    return undefined;
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KB`;
  }
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

/** An interaction's prompt with a button for each option, or how it was answered. */
function InteractionActions({
  answer,
  asks,
  interaction,
}: {
  readonly answer?: AgentAnswer;
  readonly asks: Asks;
  readonly interaction: Interaction;
}) {
  const selectedOption = interaction.request.options?.find(
    (option) => option.id === answer?.optionId,
  );

  return (
    <div className="space-y-3 rounded-lg border border-status-yellow-text/30 bg-background-primary-default p-3">
      <p className="text-body-regular text-text-secondary">{interaction.request.prompt}</p>
      {answer ? (
        <p className="text-body-medium text-text-primary">
          Responded: {selectedOption?.label ?? answer.text ?? answer.optionId}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {interaction.request.options?.map((option, index) => (
            <Button
              disabled={!asks.canRespond(interaction.interactionId)}
              key={option.id}
              onClick={() => {
                void asks.onAnswers([
                  {
                    optionId: option.id,
                    interactionId: interaction.interactionId,
                  },
                ]);
              }}
              size="small"
              type="button"
              variant={option.style === "danger" ? "danger" : index === 0 ? "primary" : "secondary"}
            >
              {option.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  );
}

function partKey(part: EveMessagePart, index: number): string {
  switch (part.type) {
    case "interaction":
      return `interaction:${part.interactionId}`;
    case "tool":
      return part.callId;
    case "reasoning":
    case "text":
      return `${part.type}:${part.id ?? index}`;
    default:
      return `${part.type}:${index}`;
  }
}

/**
 * Buttons under Zeke's reply for the obvious next move, so the owner doesn't have to type it or go
 * looking: open what changed, or recover when no supplier carries an item. Read from the tool calls
 * themselves, never from the model's prose.
 */
function FollowUps({
  parts,
  onSendText,
}: {
  readonly parts: readonly EveMessagePart[];
  readonly onSendText?: (text: string) => void | Promise<void>;
}) {
  const tools = parts.filter((p): p is EveToolPart => p.type === "tool" && p.state !== "streaming");
  let missingItem: string | undefined;
  let stockItem: string | undefined;
  for (const t of tools) {
    const out = t.output as Record<string, unknown> | undefined;
    const errorText = t.error?.message ?? "";
    const noCarrier = errorText.match(/No approved supplier carries (.+?)\./);
    if (noCarrier) missingItem = noCarrier[1];
    if (t.name === "search_known_suppliers" && Array.isArray(out?.suppliers) && out.suppliers.length === 0) {
      missingItem = typeof out.item === "string" ? out.item : missingItem;
    }
    if (t.name === "manage_stock" && out?.item && typeof (out.item as { name?: unknown }).name === "string") {
      stockItem = (out.item as { name: string }).name;
    }
  }
  if (!missingItem && !stockItem) return null;

  return (
    <div className="mt-3 flex flex-wrap items-center gap-2">
      {missingItem ? (
        <>
          {onSendText ? (
            <Button size="small" onClick={() => onSendText(`Find new suppliers for ${missingItem}`)}>
              Find new suppliers
            </Button>
          ) : null}
          <ButtonLink size="small" variant="secondary" href={`/requests/new?need=${encodeURIComponent(missingItem)}`}>
            Start a request
          </ButtonLink>
        </>
      ) : null}
      {stockItem ? (
        <ButtonLink size="small" variant="secondary" href="/stock">
          Open {stockItem} in Stock
        </ButtonLink>
      ) : null}
    </div>
  );
}


/** Copy, thumbs up and thumbs down under a finished reply; a thumbs down asks what was wrong. */
function ReplyActions({ parts }: { readonly parts: readonly EveMessagePart[] }) {
  const texts = parts.flatMap((p) => (p.type === "text" ? [p] : []));
  const text = texts.map((p) => p.text).join("\n\n").trim();
  const [copied, setCopied] = useState(false);
  const [rated, setRated] = useState<"up" | "down">();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();
  if (!text || texts.some((p) => p.state === "streaming")) return null;
  // What a person would copy: the words, not the block programs.
  const plain = text.replace(/```openui[\s\S]*?(```|$)/g, "").trim();

  const rate = (rating: "up" | "down", why?: string) =>
    start(async () => {
      setRated(rating);
      await rateReply(rating, text, why).catch(() => undefined);
    });
  const iconButton =
    "inline-flex size-7 items-center justify-center rounded-md text-foreground-icon-tertiary outline-none hover:bg-background-secondary-hover hover:text-foreground-icon-primary focus-visible:ring-2 focus-visible:ring-border-focus-ring disabled:opacity-50";

  return (
    <div className="flex flex-col gap-2">
      <div className="-ms-1.5 flex items-center gap-0.5 opacity-70 transition-opacity group-hover:opacity-100 focus-within:opacity-100 motion-reduce:transition-none">
        {plain ? (
          <button
            type="button"
            className={iconButton}
            aria-label={copied ? "Copied" : "Copy reply"}
            onClick={() => {
              void navigator.clipboard?.writeText(plain).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              });
            }}
          >
            {copied ? <RiCheckLine className="size-4" aria-hidden /> : <RiFileCopyLine className="size-4" aria-hidden />}
          </button>
        ) : null}
        <button type="button" className={cx(iconButton, rated === "up" && "text-foreground-icon-primary")} aria-label="Good reply" aria-pressed={rated === "up"} disabled={pending || rated !== undefined} onClick={() => rate("up")}>
          <RiThumbUpLine className="size-4" aria-hidden />
        </button>
        <button type="button" className={cx(iconButton, rated === "down" && "text-foreground-icon-primary")} aria-label="Bad reply" aria-pressed={rated === "down"} disabled={pending || rated !== undefined} onClick={() => setAsking(true)}>
          <RiThumbDownLine className="size-4" aria-hidden />
        </button>
        {rated ? <span className="ms-1 text-caption-1-regular text-text-tertiary">Thanks, noted in the log.</span> : null}
      </div>
      {asking && !rated ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            setAsking(false);
            rate("down", note);
          }}
        >
          <Input
            autoFocus
            size="small"
            value={note}
            onChange={setNote}
            placeholder="What was wrong? (optional)"
            aria-label="What was wrong with this reply"
            className="min-w-0 flex-1"
          />
          <Button size="small" type="submit" disabled={pending}>
            Send
          </Button>
        </form>
      ) : null}
    </div>
  );
}
