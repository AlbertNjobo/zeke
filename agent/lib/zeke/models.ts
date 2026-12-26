import { google } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { EveLanguageModel } from "eve";

/**
 * Model ids in one place.
 * - ZEKE_CHAT_PROVIDER=cloudflare runs chat on Cloudflare Workers AI. It needs CLOUDFLARE_ACCOUNT_ID
 *   and CLOUDFLARE_API_TOKEN; the keys alone change nothing.
 * - Otherwise Zeke's main chat agent uses Google directly when GOOGLE_GENERATIVE_AI_API_KEY is set.
 * - Without it, THESYS_API_KEY routes chat through OpenUI Gateway (https://api.thesys.dev/v1).
 *   Its free models can be switched off for the account, so it comes second.
 * - With neither, chat falls back to Vercel AI Gateway's free tier (tencent/hy4-flash).
 * - parse_quote (PDF/image reading) uses @ai-sdk/google directly when GOOGLE_GENERATIVE_AI_API_KEY
 *   is set, and falls back to Vercel AI Gateway otherwise.
 */
export const FREE_TIER = "tencent/hy4-flash";

export const OPENUI_GATEWAY_URL = "https://api.thesys.dev/v1";
export const OPENUI_MODEL = process.env.OPENUI_MODEL ?? "google/gemini-4-neon-free";

const GEMINI_ID = process.env.ZEKE_GEMINI_MODEL ?? "gemini-3.5-flash-lite";

export const GEMINI: string | EveLanguageModel = process.env.GOOGLE_GENERATIVE_AI_API_KEY
  ? google(GEMINI_ID)
  : `google/${GEMINI_ID}`;

export const DEFAULT_MODEL: string | EveLanguageModel = FREE_TIER;

function cloudflareChat(): EveLanguageModel | undefined {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const apiKey = process.env.CLOUDFLARE_API_TOKEN;
  if (process.env.ZEKE_CHAT_PROVIDER !== "cloudflare" || !account || !apiKey) return undefined;
  return createOpenAI({
    name: "cloudflare",
    apiKey,
    baseURL: `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1`,
  }).chat(process.env.ZEKE_CLOUDFLARE_MODEL ?? "@cf/zai-org/glm-4.7-flash") as unknown as EveLanguageModel;
}

const CLOUDFLARE_CHAT = cloudflareChat();

/** Google's models read about a million tokens; GLM-4.7-Flash on Cloudflare reads 131,072. */
export const ZEKE_CHAT_CONTEXT = CLOUDFLARE_CHAT ? 131_072 : 1_000_000;

export const ZEKE_CHAT_MODEL: string | EveLanguageModel =
  CLOUDFLARE_CHAT ??
  (process.env.GOOGLE_GENERATIVE_AI_API_KEY
    ? GEMINI
    : process.env.THESYS_API_KEY
      ? (createOpenAI({
          name: "openui",
          apiKey: process.env.THESYS_API_KEY,
          baseURL: OPENUI_GATEWAY_URL,
        }).chat(OPENUI_MODEL) as unknown as EveLanguageModel)
      : DEFAULT_MODEL);
