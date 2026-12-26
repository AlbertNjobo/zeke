import { google } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import type { EveLanguageModel } from "eve";

/**
 * Model ids in one place.
 * - Zeke's main chat agent uses Google directly when GOOGLE_GENERATIVE_AI_API_KEY is set.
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

export const ZEKE_CHAT_MODEL: string | EveLanguageModel = process.env.GOOGLE_GENERATIVE_AI_API_KEY
  ? GEMINI
  : process.env.THESYS_API_KEY
    ? (createOpenAI({
        name: "openui",
        apiKey: process.env.THESYS_API_KEY,
        baseURL: OPENUI_GATEWAY_URL,
      }).chat(OPENUI_MODEL) as unknown as EveLanguageModel)
    : DEFAULT_MODEL;
