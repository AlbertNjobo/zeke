import { google } from "@ai-sdk/google";
import type { EveLanguageModel } from "eve";

/**
 * Model ids in one place.
 * - Root agent + supplier discovery run on Vercel AI Gateway's free tier (tencent/hy4-flash)
 *   so regular turns don't burn Google AI Studio's tight free-tier daily quota.
 * - parse_quote (PDF/image reading) uses @ai-sdk/google directly when GOOGLE_GENERATIVE_AI_API_KEY
 *   is set, and falls back to Vercel AI Gateway otherwise.
 */
export const FREE_TIER = "tencent/hy4-flash";

const GEMINI_ID = process.env.ZEKE_GEMINI_MODEL ?? "gemini-3.5-flash-lite";

export const GEMINI: string | EveLanguageModel = process.env.GOOGLE_GENERATIVE_AI_API_KEY
  ? google(GEMINI_ID)
  : `google/${GEMINI_ID}`;

export const DEFAULT_MODEL: string | EveLanguageModel = FREE_TIER;
