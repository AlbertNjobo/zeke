"use client";

import { BuiltinActionType, Renderer, type ActionEvent } from "@openuidev/react-lang";
import { ThemeProvider } from "@openuidev/react-ui";
import { useRouter } from "next/navigation";
import { MessageResponse } from "@/components/ai-elements/message";
import { useThemeMode } from "@/components/application/theme/theme-toggle";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import { zekeChatLibrary } from "@/lib/openui";

function toModelMessage(event: ActionEvent): string {
  // A tapped next step reads as the buyer saying it; only a form needs its values spelled out.
  if (!event.formState || Object.keys(event.formState).length === 0) return event.humanFriendlyMessage;
  return [`User submitted: ${event.humanFriendlyMessage}`, `Form values: ${JSON.stringify(event.formState)}`].join("\n");
}

type Segment =
  | { kind: "markdown"; content: string }
  | { kind: "openui"; content: string };

/**
 * Splits an assistant reply into Markdown prose and OpenUI Lang blocks.
 * Supports both full OpenUI Lang programs (starting with `root = `) and inline ```openui fenced blocks.
 */
function parseSegments(text: string): Segment[] {
  const trimmed = text.trimStart();
  if (/^root\s*=\s*[A-Z]/.test(trimmed)) {
    return [{ kind: "openui", content: trimmed }];
  }

  const fence = /```openui[^\n]*\n([\s\S]*?)(?:```|$)/g;
  const segments: Segment[] = [];
  let cursor = 0;
  let match: RegExpExecArray | null;

  while ((match = fence.exec(text)) !== null) {
    if (match.index > cursor) {
      const before = text.slice(cursor, match.index).trim();
      if (before) segments.push({ kind: "markdown", content: before });
    }
    const code = match[1]?.trim();
    if (code) segments.push({ kind: "openui", content: code });
    cursor = match.index + match[0].length;
  }

  if (segments.length === 0) {
    return [{ kind: "markdown", content: text }];
  }
  if (cursor < text.length) {
    const tail = text.slice(cursor).trim();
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
  const mode = useThemeMode();
  const router = useRouter();
  const panel = useOptionalZekePanel();
  const segments = parseSegments(text);

  const handleAction = (event: ActionEvent) => {
    if (event.type === BuiltinActionType.ContinueConversation) {
      if (onSendText) void onSendText(toModelMessage(event));
    } else if (event.type === BuiltinActionType.OpenUrl) {
      const url = String(event.params?.url ?? "");
      if (url.startsWith("/")) {
        panel?.dockCurrentChatSession();
        router.push(url);
      } else if (/^https?:\/\//i.test(url)) {
        window.open(url, "_blank", "noopener,noreferrer");
      }
    }
  };

  if (segments.length === 1 && segments[0]?.kind === "markdown") {
    return (
      <MessageResponse caret="block" isAnimating={isStreaming}>
        {text}
      </MessageResponse>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {segments.map((seg, i) =>
        seg.kind === "openui" ? (
          <ThemeProvider key={`openui-${i}`} mode={mode}>
            <div className="w-full min-w-0">
              <Renderer
                response={seg.content}
                library={zekeChatLibrary}
                isStreaming={isStreaming}
                onAction={handleAction}
              />
            </div>
          </ThemeProvider>
        ) : (
          <MessageResponse key={`md-${i}`} caret="block" isAnimating={isStreaming && i === segments.length - 1}>
            {seg.content}
          </MessageResponse>
        ),
      )}
    </div>
  );
}
