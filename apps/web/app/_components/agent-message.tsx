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
import { useState, type FormEvent } from "react";
import {
  RiBrainLine,
  RiCheckboxCircleLine,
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
import { BashToolContent, ToolInput, ToolOutput } from "@/components/ai-elements/tool";
import { Button, ButtonLink } from "@/components/base/buttons/button";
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
import {
  InlinePoCard,
  InlineQuestionCard,
  InlineRequestForm,
  InlineRestockProposalCard,
  InlineShortlistCard,
  SavedRequestCard,
  type ClarifyDraftInput,
} from "@/components/zeke/chat-request-card";
import type { Channel } from "@/lib/zeke/views";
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

export function AgentMessage({
  message,
  view,
  isLatest = false,
  onSendText,
  ...asks
}: Asks & {
  readonly message: EveMessage;
  readonly view: SessionView;
  readonly isLatest?: boolean;
  readonly onSendText?: (text: string) => void | Promise<void>;
}) {
  const toolParts =
    message.role === "assistant"
      ? message.parts.filter((p): p is EveToolPart => p.type === "tool" && p.output !== undefined)
      : [];

  const interactiveCards = toolParts.flatMap((p) => {
    if (p.name === "clarify_or_structure_request") {
      const out = p.output as { saved?: boolean; missing?: string[]; restockId?: string; request?: ClarifyDraftInput };
      if (isLatest && onSendText && out.saved === false && (out.missing?.length ?? 0) > 0) {
        return [
          <InlineRequestForm
            key={`clarify-${p.callId}`}
            draft={p.input as ClarifyDraftInput | undefined}
            onSubmit={onSendText}
          />,
        ];
      }
      if (out.saved === true && out.restockId) {
        return [<SavedRequestCard key={`saved-${p.callId}`} restockId={out.restockId} request={out.request} />];
      }
    }
    if (p.name === "ask_buyer" && isLatest) {
      const inp = p.input as { restockId?: string; question?: string; options?: string[] } | undefined;
      const out = p.output as { questionId?: string; restockId?: string; question?: string; options?: string[] };
      const question = out.question ?? inp?.question;
      const options = out.options ?? inp?.options ?? [];
      if (question && options.length > 0) {
        return [
          <InlineQuestionCard
            key={`ask-${p.callId}`}
            restockId={out.restockId ?? inp?.restockId}
            questionId={out.questionId}
            question={question}
            options={options}
            onSendText={onSendText}
          />,
        ];
      }
    }
    if (p.name === "propose_restock" && isLatest) {
      const out = p.output as {
        restockId?: string;
        status?: string;
        quantity?: number;
        estimateInclVat?: string;
        suppliers?: string[];
      };
      if (out.restockId && out.status === "proposed") {
        return [
          <InlineRestockProposalCard
            key={`restock-${p.callId}`}
            restockId={out.restockId}
            quantity={out.quantity}
            estimateInclVat={out.estimateInclVat}
            suppliers={out.suppliers}
          />,
        ];
      }
    }
    if (p.name === "propose_shortlist" && isLatest) {
      const out = p.output as {
        restockId?: string;
        entries?: Array<{ supplier?: string; channel?: Channel; isNew?: boolean }>;
      };
      if (out.restockId && out.entries?.length) {
        return [<InlineShortlistCard key={`shortlist-${p.callId}`} restockId={out.restockId} entries={out.entries} />];
      }
    }
    if (p.name === "draft_po" && isLatest) {
      const inp = p.input as { restockId?: string } | undefined;
      const out = p.output as {
        poNumber?: string;
        supplier?: string;
        totalInclVat?: string | number;
        blocked?: boolean;
        limit?: number;
        largestQuantityUnderLimit?: number;
      };
      if (inp?.restockId && (out.poNumber || out.blocked)) {
        return [
          <InlinePoCard
            key={`po-${p.callId}`}
            restockId={inp.restockId}
            poNumber={out.poNumber}
            supplier={out.supplier}
            totalInclVat={out.totalInclVat}
            blocked={out.blocked}
            limit={out.limit}
            largestQuantityUnderLimit={out.largestQuantityUnderLimit}
          />,
        ];
      }
    }
    return [];
  });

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
            <AgentMessagePart asks={asks} key={partKey(block, index)} part={block} />
          ),
        )}
        {interactiveCards}
        {message.role === "assistant" && isLatest ? <FollowUps parts={message.parts} onSendText={onSendText} /> : null}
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
    const isStep =
      part.type === "reasoning" ||
      (part.type === "tool" && asks.questionsFor(part.callId).length === 0);
    const last = blocks.at(-1);
    if (!isStep) blocks.push(part);
    else if (Array.isArray(last)) last.push(part as Step);
    else blocks.push([part as Step]);
  }
  return blocks;
}

function AgentMessagePart({ asks, part }: { readonly asks: Asks; readonly part: EveMessagePart }) {
  switch (part.type) {
    case "text":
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

  return (
    <>
      {steps.length === 1 ? (
        lines
      ) : (
        <TraceCollapsible onOpenChange={setOpen} open={open ?? waiting}>
          <TraceCollapsibleTrigger>
            <TraceLine status={working ? "running" : endedInFailure ? "error" : undefined}>
              <TraceTitle>
                {working
                  ? "Working"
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
        <Icon />
      </TraceIcon>
      <TraceTitle>{part.label}</TraceTitle>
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
      className="gap-4 rounded-2xl border border-border-button-default bg-background-primary-default p-4"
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
    <div className="space-y-3 rounded-2xl border border-border-button-default bg-background-primary-default p-3">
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
    <div className="space-y-3 rounded-2xl border border-status-yellow-text/30 bg-background-primary-default p-3">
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
