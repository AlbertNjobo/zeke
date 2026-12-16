"use client";

import dynamic from "next/dynamic";
import { MessageResponse } from "@/components/ai-elements/message";
import { Skeleton } from "@/components/base/skeleton/skeleton";

// The OpenUI runtime, Zeke's OpenUI library and OpenUI's stylesheet load only once a reply contains a block.
const OpenUIBlock = dynamic(() => import("@/components/zeke/openui-block").then((m) => m.OpenUIBlock), {
  ssr: false,
  loading: () => <Skeleton className="h-24 w-full" />,
});

type Segment =
  | { kind: "markdown"; content: string }
  | { kind: "openui"; content: string };

/**
 * While streaming, drop a trailing line that may still become an ```openui fence (```, ```op, ```openui …)
 * so it never flashes as an empty Markdown code block. A closing fence of an open code block is kept.
 */
function holdBackPartialFence(text: string): string {
  const lastBreak = text.lastIndexOf("\n");
  const lastLine = text.slice(lastBreak + 1).trimStart();
  if (!/^`{1,3}(?:o(?:p(?:e(?:n(?:u(?:i[^\n]*)?)?)?)?)?)?$/.test(lastLine)) return text;
  const before = lastBreak === -1 ? "" : text.slice(0, lastBreak);
  const openFences = before.split("\n").filter((line) => /^\s*```/.test(line)).length;
  return openFences % 2 === 1 ? text : before;
}

/**
 * Splits an assistant reply into Markdown prose and OpenUI Lang blocks.
 * Supports both full OpenUI Lang programs (starting with `root = `) and inline ```openui fenced blocks.
 */
function parseSegments(text: string, isStreaming: boolean): Segment[] {
  const trimmed = text.trimStart();
  if (/^root\s*=\s*[A-Z]/.test(trimmed)) {
    return [{ kind: "openui", content: trimmed }];
  }
  // The first characters of a full program: wait for it rather than flashing "root =" as prose.
  if (isStreaming && trimmed && /^r(?:o(?:o(?:t\s*(?:=\s*)?)?)?)?$/.test(trimmed)) return [];

  const source = isStreaming ? holdBackPartialFence(text) : text;
  const fence = /```openui[^\n]*\n([\s\S]*?)(?:```|$)/g;
  const segments: Segment[] = [];
  let cursor = 0;
  let matched = false;
  let match: RegExpExecArray | null;

  while ((match = fence.exec(source)) !== null) {
    matched = true;
    if (match.index > cursor) {
      const before = source.slice(cursor, match.index).trim();
      if (before) segments.push({ kind: "markdown", content: before });
    }
    const code = match[1]?.trim();
    if (code) segments.push({ kind: "openui", content: code });
    cursor = match.index + match[0].length;
  }

  if (!matched) {
    return source ? [{ kind: "markdown", content: source }] : [];
  }
  if (cursor < source.length) {
    const tail = source.slice(cursor).trim();
    if (tail) segments.push({ kind: "markdown", content: tail });
  }
  return segments;
}

export function OpenUIMessageText({
  text,
  isStreaming,
  onSendText,
}: {
  readonly text: string;
  readonly isStreaming: boolean;
  readonly onSendText?: (text: string) => void | Promise<void>;
}) {
  const segments = parseSegments(text, isStreaming);

  // One wrapper whatever the reply holds, so prose keeps its node when a block arrives mid-stream.
  return (
    <div className="flex flex-col gap-3">
      {segments.map((seg, i) =>
        seg.kind === "openui" ? (
          <OpenUIBlock key={`openui-${i}`} content={seg.content} isStreaming={isStreaming} onSendText={onSendText} />
        ) : (
          <MessageResponse key={`md-${i}`} caret="block" isAnimating={isStreaming && i === segments.length - 1}>
            {seg.content}
          </MessageResponse>
        ),
      )}
    </div>
  );
}
