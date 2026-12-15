"use client";

import "@openuidev/react-ui/layered/styles/index.css";
import { BuiltinActionType, Renderer, type ActionEvent } from "@openuidev/react-lang";
import { ThemeProvider } from "@openuidev/react-ui";
import { useRouter } from "next/navigation";
import { useThemeMode } from "@/components/application/theme/theme-toggle";
import { useOptionalZekePanel } from "@/components/zeke/zeke-panel";
import { zekeChatLibrary } from "@/lib/openui";

/**
 * One OpenUI Lang block inside a chat reply. Kept in its own module so the OpenUI runtime, Zeke's
 * OpenUI library and OpenUI's stylesheet load only when a reply actually contains a block
 * (openui-message.tsx imports this through next/dynamic).
 *
 * The stylesheet is the "layered" build (`@layer openui`). app/globals.css reserves that layer's
 * position right after Tailwind's layers, so loading it late does not change the cascade.
 */

function toModelMessage(event: ActionEvent): string {
  // A tapped next step reads as the buyer saying it; only a form needs its values spelled out.
  if (!event.formState || Object.keys(event.formState).length === 0) return event.humanFriendlyMessage;
  return [`User submitted: ${event.humanFriendlyMessage}`, `Form values: ${JSON.stringify(event.formState)}`].join("\n");
}

export function OpenUIBlock({
  content,
  isStreaming,
  onSendText,
}: {
  readonly content: string;
  readonly isStreaming: boolean;
  readonly onSendText?: (text: string) => void | Promise<void>;
}) {
  const mode = useThemeMode();
  const router = useRouter();
  const panel = useOptionalZekePanel();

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

  return (
    <ThemeProvider mode={mode}>
      <div className="w-full min-w-0">
        <Renderer response={content} library={zekeChatLibrary} isStreaming={isStreaming} onAction={handleAction} />
      </div>
    </ThemeProvider>
  );
}
