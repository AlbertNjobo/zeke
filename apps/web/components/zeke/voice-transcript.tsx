"use client";

import { interaction, interactions } from "eve/events";
import type { EveMessage, UseEveAgentReturn } from "eve/react";
import { Fragment, type ReactNode } from "react";
import { AgentMessage } from "@/app/_components/agent-message";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";

export type VoiceTurn = { speaker: "user" | "assistant"; text: string };

/**
 * A voice call's transcript, with the agent's tool calls and approval prompts shown where each request
 * was made. Shared by the GPT-Live-1 call and the free browser-speech call.
 */
export function VoiceTranscript({
  agent,
  turns,
  anchors,
  empty,
  live,
}: {
  readonly agent: Pick<UseEveAgentReturn, "messages" | "view" | "respond">;
  readonly turns: readonly VoiceTurn[];
  /** Transcript length when each eve request was sent. */
  readonly anchors: readonly number[];
  /** Shown before anything is said. */
  readonly empty?: ReactNode;
  /** The buyer's words while they're still speaking. */
  readonly live?: string;
}) {
  const canRespond = (requestId: string) => interaction(agent.view, requestId)?.status === "open";
  const questionsFor = (callId: string) =>
    interactions(agent.view).filter((input) => input.request.kind === "question" && input.call?.callId === callId);

  // eve's k-th user message is the k-th request sent. Its text duplicates the transcript, and so does
  // the spoken answer, so only tool calls and approval prompts show.
  const activity: EveMessage[][] = [];
  for (const message of agent.messages) {
    if (message.role === "user") activity.push([]);
    else activity.at(-1)?.push({ ...message, parts: message.parts.filter((part) => part.type === "tool" || part.type === "interaction") });
  }
  const activityAt = (index: number) =>
    activity
      .flatMap((messages, request) => (anchors[request] === index ? messages : []))
      .filter((message) => message.parts.length > 0)
      .map((message) => (
        <AgentMessage
          canRespond={canRespond}
          view={agent.view}
          key={message.id}
          message={message}
          onAnswers={async (responses) => {
            await agent.respond(responses).catch(() => {});
          }}
          questionsFor={questionsFor}
        />
      ));

  return (
    <Conversation className="min-h-0 flex-1">
      <ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-4 pt-6 pb-10 sm:px-6">
        {turns.length === 0 && !live ? empty : null}
        {turns.map((turn, index) => (
          <Fragment key={index}>
            {activityAt(index)}
            <Message from={turn.speaker}>
              <MessageContent>
                <MessageResponse>{turn.text}</MessageResponse>
              </MessageContent>
            </Message>
          </Fragment>
        ))}
        {activityAt(turns.length)}
        {live ? (
          <Message from="user" data-optimistic="true">
            <MessageContent>
              <MessageResponse>{live}</MessageResponse>
            </MessageContent>
          </Message>
        ) : null}
      </ConversationContent>
      <ConversationScrollButton />
    </Conversation>
  );
}
