import { createMemoryState } from "@chat-adapter/state-memory";
import { createWhatsAppAdapter } from "@chat-adapter/whatsapp";
import type { Message, Thread } from "chat";
import { chatSdkChannel, messageContentOf } from "eve/channels/chat-sdk";
import { waNumber } from "../lib/zeke/whatsapp";

/**
 * Direct buyer-to-Zeke WhatsApp channel via Eve Chat SDK (`/eve/v1/whatsapp`).
 * Uses the same Meta Cloud API credentials as Zeke's supplier lane, while keeping buyer prompts
 * restricted to `WHATSAPP_ALLOWED_NUMBERS` when configured.
 */

function isAllowedSender(message: Message): boolean {
  const raw = process.env.WHATSAPP_ALLOWED_NUMBERS?.trim();
  if (!raw) return true;
  const allowed = raw
    .split(",")
    .map((entry) => waNumber(entry))
    .filter(Boolean);
  if (allowed.length === 0) return true;
  const sender = waNumber(message.author.userId || message.author.userName);
  return Boolean(sender) && allowed.includes(sender);
}

export const { bot, channel, send } = chatSdkChannel({
  userName: "Zeke",
  adapters: {
    whatsapp: createWhatsAppAdapter({
      // Build-time module discovery runs without secrets; empty fallbacks defer failure until live config.
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN?.trim() || "unconfigured",
      appSecret: process.env.WHATSAPP_APP_SECRET?.trim() || "unconfigured",
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID?.trim() || "unconfigured",
      verifyToken: process.env.WHATSAPP_VERIFY_TOKEN?.trim() || "unconfigured-verify-token",
      userName: "Zeke",
    }),
  },
  state: createMemoryState(),
  concurrency: "concurrent",
  // WhatsApp messages cannot be edited after send, so post each complete reply once.
  streaming: false,
});

bot.onNewMention(async (thread: Thread, message: Message) => {
  const allowed = isAllowedSender(message);
  console.info("[zeke:whatsapp-channel] inbound", {
    event: "mention",
    allowed,
    hasText: Boolean(message.text),
  });
  if (!allowed) return;
  await thread.subscribe();
  await send(messageContentOf(message), { thread, idempotencyKey: message.id });
});

bot.onSubscribedMessage(async (thread: Thread, message: Message) => {
  const allowed = isAllowedSender(message);
  console.info("[zeke:whatsapp-channel] inbound", {
    event: "subscribed",
    allowed,
    hasText: Boolean(message.text),
  });
  if (!allowed) return;
  await send(messageContentOf(message), { thread, idempotencyKey: message.id });
});

export default channel;
